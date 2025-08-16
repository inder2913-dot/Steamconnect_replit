import type { Express } from "express";
import { createServer, type Server } from "http";
import { Server as SocketServer } from "socket.io";

// Store active sessions with PINs
const activeSessions: Map<string, { 
  hostSocketId: string; 
  annotations: any[];
  createdAt: Date;
  lastActivity: Date;
}> = new Map();

export function registerRoutes(app: Express): Server {
  const httpServer = createServer(app);
  const io = new SocketServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  // API endpoint for status
  app.get('/api/status', (req, res) => {
    res.json({ 
      status: 'connected', 
      timestamp: new Date().toISOString(),
      activeSessions: activeSessions.size
    });
  });

  // API endpoint to start a new session (for admin)
  app.post('/api/start-session', (req, res) => {
    const { role } = req.body;
    
    if (role !== 'host') {
      return res.status(400).json({ error: 'Invalid role' });
    }

    // Generate a 6-digit numeric PIN to match user portal expectations
    const pin = Math.floor(100000 + Math.random() * 900000).toString();
    
    // Create session
    const session = {
      pin,
      status: 'active',
      createdAt: new Date().toISOString(),
      connectedAt: null
    };

    res.json(session);
  });

  // API endpoint to join session with PIN (for users)
  app.post('/api/join-session', (req, res) => {
    const { pin } = req.body;
    
    if (!pin) {
      return res.status(400).json({ error: 'PIN is required' });
    }

    // Validate PIN format (6-digit numeric)
    if (pin.length !== 6 || !/^\d{6}$/.test(pin)) {
      return res.status(400).json({ error: 'Invalid PIN format. PIN must be 6 digits.' });
    }

    // Check if session exists in active sessions
    if (!activeSessions.has(pin)) {
      return res.status(400).json({ error: 'Session not found or inactive. Please check your PIN.' });
    }

    const session = {
      pin,
      status: 'active',
      connectedAt: new Date().toISOString()
    };

    res.json(session);
  });

  // API endpoint to create sessions (POST /api/sessions)
  app.post('/api/sessions', (req, res) => {
    const { sessionType, estimatedDuration } = req.body;
    
    // Generate a 6-digit numeric PIN to match user portal expectations
    const pin = Math.floor(100000 + Math.random() * 900000).toString();
    
    const session = {
      pin,
      status: 'active',
      sessionType: sessionType || 'General Support',
      estimatedDuration: estimatedDuration || '30 minutes',
      createdAt: new Date().toISOString(),
      connectedAt: null
    };

    // Store the session in activeSessions so users can join
    const now = new Date();
    activeSessions.set(pin, { 
      hostSocketId: null, // Will be set when host joins
      annotations: [],
      createdAt: now,
      lastActivity: now,
      sessionData: session
    });

    res.json(session);
  });

  // API endpoint to get active sessions (GET /api/sessions)
  app.get('/api/sessions', (req, res) => {
    const sessions = Array.from(activeSessions.entries()).map(([pin, data]) => ({
      pin,
      status: 'active',
      createdAt: new Date().toISOString()
    }));
    
    res.json(sessions);
  });

  // Socket.IO for WebRTC signaling and streaming
  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Store socket reference globally for WebRTC signaling
    (global as any).webrtcSocket = socket;

    // Send current user counts for a session
    const sendUserCounts = (sessionPin?: string) => {
      if (sessionPin) {
        const roomName = `session-${sessionPin}`;
        const room = io.sockets.adapter.rooms.get(roomName);
        let hosts = 0, guests = 0;
        
        if (room) {
          room.forEach(socketId => {
            const socket = io.sockets.sockets.get(socketId);
            if (socket?.data?.role === 'host') hosts++;
            if (socket?.data?.role === 'guest') guests++;
          });
        }
        
        io.to(roomName).emit('user-count', { hosts, guests });
        console.log(`Session ${sessionPin}: ${hosts} hosts, ${guests} guests`);
      }
    };

    // Host starts a session with PIN
    socket.on('join-as-host', (pin: string) => {
      console.log('User starting session as host with PIN:', pin);
      socket.data.role = 'host';
      socket.data.sessionPin = pin;
      
      const roomName = `session-${pin}`;
      socket.join(roomName);
      
      // Store session with timestamps
      const now = new Date();
      activeSessions.set(pin, { 
        hostSocketId: socket.id, 
        annotations: [],
        createdAt: now,
        lastActivity: now
      });
      
      sendUserCounts(pin);
      socket.to(roomName).emit('host-joined');
    });

    // Guest joins session with PIN
    socket.on('join-as-guest', (pin: string) => {
      console.log('User joining as guest with PIN:', pin);
      
      // Check if session exists
      if (!activeSessions.has(pin)) {
        socket.emit('invalid-pin');
        return;
      }
      
      socket.data.role = 'guest';
      socket.data.sessionPin = pin;
      
      const roomName = `session-${pin}`;
      socket.join(roomName);
      
      sendUserCounts(pin);
      socket.to(roomName).emit('guest-joined');
    });

    // New join-session handler for AugVueAssist interface
    socket.on('join-session', (data) => {
      console.log('Socket join-session event:', data);
      const { sessionId, role, userId } = data;
      
      socket.data.role = role;
      socket.data.sessionPin = sessionId;
      socket.data.userId = userId;
      
      const roomName = `session-${sessionId}`;
      socket.join(roomName);
      
      if (role === 'host') {
        // Store or update session
        activeSessions.set(sessionId, { 
          hostSocketId: socket.id, 
          annotations: [],
          createdAt: new Date(),
          lastActivity: new Date()
        });
      } else if (role === 'guest') {
        // Notify host that guest has joined
        socket.to(roomName).emit('join-session', {
          sessionId,
          role: 'guest',
          userId
        });
      }
      
      sendUserCounts(sessionId);
    });

    // Simple-stream WebRTC signaling handlers
    socket.on('join-as-sender', () => {
      console.log('Sender joined (user starting video):', socket.id);
      const sessionId = socket.data.sessionPin;
      if (sessionId) {
        socket.to(`session-${sessionId}`).emit('sender-joined');
      } else {
        socket.broadcast.emit('sender-joined');
      }
    });

    socket.on('join-as-receiver', () => {
      console.log('User joined as receiver (legacy):', socket.id);
      socket.broadcast.emit('receiver-joined');
    });

    // WebRTC signaling - scoped to session
    socket.on('offer', (data) => {
      console.log('Relaying offer from sender to receiver', data);
      const sessionId = data.sessionId || socket.data.sessionPin;
      if (sessionId) {
        socket.to(`session-${sessionId}`).emit('offer', data);
      } else {
        socket.broadcast.emit('offer', data);
      }
    });

    socket.on('answer', (data) => {
      console.log('Relaying answer from receiver to sender', data);
      const sessionId = data.sessionId || socket.data.sessionPin;
      if (sessionId) {
        socket.to(`session-${sessionId}`).emit('answer', data);
      } else {
        socket.broadcast.emit('answer', data);
      }
    });

    socket.on('ice-candidate', (data) => {
      console.log('Relaying ICE candidate', data);
      const sessionId = data.sessionId || socket.data.sessionPin;
      if (sessionId) {
        socket.to(`session-${sessionId}`).emit('ice-candidate', data);
      } else {
        socket.broadcast.emit('ice-candidate', data);
      }
    });

    // Return stream signaling (agent sends annotated video back to user)
    socket.on('return-offer', (data) => {
      const { sessionId, offer } = data;
      console.log(`Relaying return offer for session ${sessionId}`);
      socket.to(`session-${sessionId}`).emit('return-offer', offer);
    });

    socket.on('return-answer', (data) => {
      const { sessionId, answer } = data;
      console.log(`Relaying return answer for session ${sessionId}`);
      socket.to(`session-${sessionId}`).emit('return-answer', answer);
    });

    socket.on('return-ice-candidate', (data) => {
      const { sessionId, candidate } = data;
      console.log(`Relaying return ICE candidate for session ${sessionId}`);
      socket.to(`session-${sessionId}`).emit('return-ice-candidate', data);
    });

    // Annotation handling
    socket.on('annotation-draw', (data) => {
      const { sessionId, ...annotationData } = data;
      console.log(`Relaying annotation-draw to session ${sessionId}:`, annotationData);
      
      // Broadcast to all users in the session room (especially guests)
      io.to(`session-${sessionId}`).emit('annotation-draw', annotationData);
      console.log(`Annotation sent to room: session-${sessionId}`);
    });

    socket.on('annotation-clear', (data) => {
      const { sessionId } = data;
      console.log(`Clearing annotations for session ${sessionId}`);
      
      // Broadcast to all users in the session room
      io.to(`session-${sessionId}`).emit('annotation-clear');
      console.log(`Clear annotation sent to room: session-${sessionId}`);
    });

    socket.on('annotation-add', (annotation) => {
      const sessionPin = socket.data.sessionPin;
      if (sessionPin && activeSessions.has(sessionPin)) {
        const session = activeSessions.get(sessionPin)!;
        session.annotations.push(annotation);
        
        // Broadcast to all users in session
        io.to(`session-${sessionPin}`).emit('annotation-update', session.annotations);
        console.log(`Annotation added to session ${sessionPin}`);
      }
    });

    socket.on('annotation-undo', () => {
      const sessionPin = socket.data.sessionPin;
      if (sessionPin && activeSessions.has(sessionPin)) {
        const session = activeSessions.get(sessionPin)!;
        session.annotations.pop();
        
        // Broadcast updated annotations
        io.to(`session-${sessionPin}`).emit('annotation-update', session.annotations);
        console.log(`Annotation undone in session ${sessionPin}`);
      }
    });

    // End session (only host can do this)
    socket.on('end-session', () => {
      const sessionPin = socket.data.sessionPin;
      if (sessionPin && socket.data.role === 'host') {
        // Notify all users in session
        io.to(`session-${sessionPin}`).emit('session-ended');
        
        // Clean up session
        activeSessions.delete(sessionPin);
        console.log(`Session ${sessionPin} ended by host`);
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
      
      const sessionPin = socket.data.sessionPin;
      if (sessionPin) {
        // Don't automatically end session when host disconnects
        // Allow hosts to reconnect to existing sessions
        // Sessions will be cleaned up via explicit end-session or timeout
        sendUserCounts(sessionPin);
        
        if (socket.data.role === 'host') {
          console.log(`Host disconnected from session ${sessionPin}, but session remains active`);
        }
      }
    });

    // Legacy simple streaming support (for backwards compatibility)
    socket.on('join-as-sender', () => {
      console.log('User joined as sender (legacy):', socket.id);
      socket.data.role = 'sender';
      socket.join('streaming-room');
      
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
      socket.to('streaming-room').emit('sender-joined');
    });

    socket.on('join-as-receiver', () => {
      console.log('User joined as receiver (legacy):', socket.id);
      socket.data.role = 'receiver';
      socket.join('streaming-room');
      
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
      socket.to('streaming-room').emit('receiver-joined');
    });
  });

  return httpServer;
}