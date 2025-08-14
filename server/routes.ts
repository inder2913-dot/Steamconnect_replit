import type { Express } from "express";
import { createServer, type Server } from "http";
import { Server as SocketIOServer } from "socket.io";

interface ConnectionCounts {
  senders: number;
  receivers: number;
  total: number;
}

interface RoomData {
  senders: Set<string>;
  receivers: Set<string>;
}

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);
  
  // Initialize Socket.IO
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    },
    transports: ['websocket', 'polling']
  });

  // Track room data
  const roomData: RoomData = {
    senders: new Set(),
    receivers: new Set()
  };

  const getConnectionCounts = (): ConnectionCounts => ({
    senders: roomData.senders.size,
    receivers: roomData.receivers.size,
    total: roomData.senders.size + roomData.receivers.size
  });

  const broadcastUserCount = () => {
    const counts = getConnectionCounts();
    io.emit('user-count', counts);
  };

  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // Send initial user count
    socket.emit('user-count', getConnectionCounts());

    // Handle joining as sender
    socket.on('join-as-sender', () => {
      console.log('User joined as sender:', socket.id);
      roomData.senders.add(socket.id);
      socket.join('streaming-room');
      broadcastUserCount();
      
      // Notify receivers that a sender is available
      socket.to('streaming-room').emit('sender-available');
    });

    // Handle joining as receiver
    socket.on('join-as-receiver', () => {
      console.log('User joined as receiver:', socket.id);
      roomData.receivers.add(socket.id);
      socket.join('streaming-room');
      broadcastUserCount();
      
      // Notify senders that a receiver joined
      socket.to('streaming-room').emit('receiver-joined');
    });

    // Handle WebRTC signaling
    socket.on('offer', (data) => {
      console.log('Relaying offer from:', socket.id);
      socket.to('streaming-room').emit('offer', {
        ...data,
        senderId: socket.id
      });
    });

    socket.on('answer', (data) => {
      console.log('Relaying answer from:', socket.id);
      socket.to('streaming-room').emit('answer', {
        ...data,
        senderId: socket.id
      });
    });

    socket.on('ice-candidate', (data) => {
      console.log('Relaying ICE candidate from:', socket.id);
      socket.to('streaming-room').emit('ice-candidate', {
        ...data,
        senderId: socket.id
      });
    });

    // Handle leaving room
    socket.on('leave-room', () => {
      handleUserLeave(socket.id);
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
      handleUserLeave(socket.id);
    });

    function handleUserLeave(socketId: string) {
      let wasInRoom = false;
      
      if (roomData.senders.has(socketId)) {
        roomData.senders.delete(socketId);
        wasInRoom = true;
        // Notify receivers that sender left
        socket.to('streaming-room').emit('sender-left');
      }
      
      if (roomData.receivers.has(socketId)) {
        roomData.receivers.delete(socketId);
        wasInRoom = true;
        // Notify senders that receiver left
        socket.to('streaming-room').emit('receiver-left');
      }
      
      if (wasInRoom) {
        socket.leave('streaming-room');
        broadcastUserCount();
      }
    }
  });

  return httpServer;
}
