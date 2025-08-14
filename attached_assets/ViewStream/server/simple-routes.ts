import express from 'express';
import { Server } from 'socket.io';
import { createServer } from 'http';

export function setupSimpleServer(app: express.Application) {
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Simple streaming handlers
    socket.on('join-as-sender', () => {
      console.log('User joined as sender:', socket.id);
      socket.data.role = 'sender';
      socket.join('streaming-room');
      socket.to('streaming-room').emit('sender-joined');
    });

    socket.on('join-as-receiver', () => {
      console.log('User joined as receiver:', socket.id);
      socket.data.role = 'receiver';
      socket.join('streaming-room');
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
    });
  });

  return httpServer;
}