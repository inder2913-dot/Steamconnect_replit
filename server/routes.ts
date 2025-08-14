import type { Express } from "express";
import { createServer, type Server } from "http";
import { Server as SocketServer } from "socket.io";

export function registerRoutes(app: Express): Server {
  const httpServer = createServer(app);
  const io = new SocketServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  // Simple API endpoint for status
  app.get('/api/status', (req, res) => {
    res.json({ status: 'connected', timestamp: new Date().toISOString() });
  });

  // Socket.IO for simple streaming
  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Send current user counts
    const sendUserCounts = () => {
      const room = io.sockets.adapter.rooms.get('streaming-room');
      let senders = 0, receivers = 0;
      
      if (room) {
        room.forEach(socketId => {
          const socket = io.sockets.sockets.get(socketId);
          if (socket?.data?.role === 'sender') senders++;
          if (socket?.data?.role === 'receiver') receivers++;
        });
      }
      
      io.to('streaming-room').emit('user-count', { senders, receivers });
      console.log(`Room status: ${senders} senders, ${receivers} receivers`);
    };

    // Simple streaming handlers
    socket.on('join-as-sender', () => {
      console.log('User joined as sender:', socket.id);
      socket.data.role = 'sender';
      socket.join('streaming-room');
      sendUserCounts();
      socket.to('streaming-room').emit('sender-joined');
    });

    socket.on('join-as-receiver', () => {
      console.log('User joined as receiver:', socket.id);
      socket.data.role = 'receiver';
      socket.join('streaming-room');
      sendUserCounts();
      socket.to('streaming-room').emit('receiver-joined');
    });

    // WebRTC signaling
    socket.on('offer', (offer) => {
      console.log('Relaying offer from sender to receiver');
      socket.to('streaming-room').emit('offer', offer);
    });

    socket.on('answer', (answer) => {
      console.log('Relaying answer from receiver to sender');
      socket.to('streaming-room').emit('answer', answer);
    });

    socket.on('ice-candidate', (candidate) => {
      console.log('Relaying ICE candidate');
      socket.to('streaming-room').emit('ice-candidate', candidate);
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
      sendUserCounts();
    });
  });

  return httpServer;
}