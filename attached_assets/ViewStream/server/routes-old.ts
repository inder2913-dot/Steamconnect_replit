import type { Express } from "express";
import { createServer, type Server } from "http";
import { Server as SocketIOServer } from 'socket.io';
import { storage } from "./storage";
import { insertRoomSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);
  
  // Socket.IO server for WebRTC signaling
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true
    },
    path: '/socket.io'
  });

  const ADMIN_TOKEN = process.env.ADMIN_TOKEN || null;

  // Room management API routes
  app.get('/api/rooms', async (req, res) => {
    try {
      const rooms = await storage.getActiveRooms();
      res.json(rooms);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch rooms' });
    }
  });

  app.post('/api/rooms', async (req, res) => {
    try {
      const roomData = insertRoomSchema.parse(req.body);
      const room = await storage.createRoom(roomData);
      res.json(room);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: 'Invalid room data', details: error.errors });
      } else {
        res.status(500).json({ error: 'Failed to create room' });
      }
    }
  });

  app.put('/api/rooms/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const room = await storage.updateRoom(id, updates);
      if (!room) {
        res.status(404).json({ error: 'Room not found' });
      } else {
        res.json(room);
      }
    } catch (error) {
      res.status(500).json({ error: 'Failed to update room' });
    }
  });

  app.delete('/api/rooms/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const success = await storage.deleteRoom(id);
      if (!success) {
        res.status(404).json({ error: 'Room not found' });
      } else {
        res.json({ success: true });
      }
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete room' });
    }
  });

  // Simple gate for /admin route via query token when ADMIN_TOKEN is set
  app.get('/admin', (req, res, next) => {
    if (!ADMIN_TOKEN) return next();
    if (req.query.token === ADMIN_TOKEN) return next();
    return res.status(403).send('Forbidden: missing or invalid token');
  });

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Handle room joining
    socket.on('join', async ({ room, role, token }) => {
      console.log(`Join request: room=${room}, role=${role}, token=${token ? 'provided' : 'none'}, socket=${socket.id}`);
      
      if (!room || !role) {
        console.log('Missing room or role');
        socket.emit('error-msg', 'room and role are required');
        return;
      }

      // Validate admin token if required
      if (role === 'admin' && ADMIN_TOKEN && token !== ADMIN_TOKEN) {
        console.log('Invalid admin token');
        socket.emit('error-msg', 'invalid admin token');
        return;
      }

      // Check if room exists, create if user is joining
      let roomData = await storage.getRoom(room);
      console.log(`Existing room data:`, roomData);
      
      if (!roomData && role === 'user') {
        console.log(`Creating new room: ${room}`);
        // Auto-create room when user joins
        try {
          roomData = await storage.createRoom({
            id: room,
            name: `Room ${room}`,
            description: 'User-created room'
          });
          console.log(`Room created successfully:`, roomData);
        } catch (err) {
          console.error('Failed to create room:', err);
          socket.emit('error-msg', 'Failed to create room');
          return;
        }
      } else if (!roomData && role === 'admin') {
        console.log('Admin trying to join non-existent room');
        socket.emit('error-msg', 'Room does not exist');
        return;
      }

      socket.data.role = role;
      socket.data.room = room;
      socket.join(room);
      
      // Update room status
      if (role === 'user') {
        console.log(`Updating room ${room} - user sharing: true`);
        await storage.updateRoom(room, { hasUserSharing: true });
      } else if (role === 'admin') {
        const currentAdminCount = parseInt(roomData?.adminCount || "0");
        console.log(`Updating room ${room} - admin count: ${currentAdminCount + 1}`);
        await storage.updateRoom(room, { adminCount: (currentAdminCount + 1).toString() });
      }
      
      // Send confirmation back to the joining socket first
      socket.emit('join-success', { room, role });
      
      // Then notify other peers in the room
      setTimeout(() => {
        socket.to(room).emit('peer-joined', { role, socketId: socket.id });
        console.log(`Notified other peers that ${role} joined room ${room}`);
      }, 100);
      
      console.log(`${role} successfully joined room: ${room}`);
    });

    // Relay WebRTC signaling messages
    socket.on('offer', ({ room, sdp }) => {
      console.log(`Relaying offer from ${socket.data.role} to room: ${room}`);
      console.log(`Offer SDP type: ${sdp?.type}, Room has ${io.sockets.adapter.rooms.get(room)?.size || 0} members`);
      socket.to(room).emit('offer', { sdp, from: socket.id });
    });

    socket.on('answer', ({ room, sdp }) => {
      console.log(`Relaying answer from ${socket.data.role} to room: ${room}`);
      console.log(`Answer SDP type: ${sdp?.type}`);
      socket.to(room).emit('answer', { sdp, from: socket.id });
    });

    socket.on('ice-candidate', ({ room, candidate }) => {
      console.log('Relaying ICE candidate to room:', room);
      socket.to(room).emit('ice-candidate', { candidate, from: socket.id });
    });

    // Handle admin request for user to send offer
    socket.on('request-offer', ({ room }) => {
      console.log('Admin requesting offer for room:', room);
      socket.to(room).emit('request-offer', { from: socket.id });
    });

    // Handle disconnection
    socket.on('disconnect', async () => {
      console.log('Client disconnected:', socket.id);
      if (socket.data.room) {
        const room = socket.data.room;
        const role = socket.data.role;
        
        // Update room status based on who left
        if (role === 'user') {
          await storage.updateRoom(room, { hasUserSharing: false });
        } else if (role === 'admin') {
          const roomData = await storage.getRoom(room);
          if (roomData) {
            const currentAdminCount = Math.max(0, parseInt(roomData.adminCount || "0") - 1);
            await storage.updateRoom(room, { adminCount: currentAdminCount.toString() });
          }
        }
        
        socket.to(room).emit('peer-left', { 
          role: role,
          socketId: socket.id 
        });
      }
    });

    // Handle errors
    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });
  });

  return httpServer;
}
