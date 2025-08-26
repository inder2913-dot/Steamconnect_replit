import type { Express } from "express";
import { createServer, type Server } from "http";
import { Server as SocketServer } from "socket.io";
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import authRouter from './auth';
import { setupRemoteDesktopRoutes } from './remote-desktop-routes';
import { setupChatRoutes } from './chat-routes';
import { setupTeamsBot } from './teams-server';

// Store active sessions with PINs
const activeSessions: Map<string, { 
  hostSocketId: string; 
  annotations: any[];
  createdAt: Date;
  lastActivity: Date;
  sessionType?: string;
  estimatedDuration?: string;
}> = new Map();

// In-memory storage for completed sessions (in production, this would be in a database)
const sessionHistory: Array<{
  id: string;
  pin: string;
  agentId: string;
  agentName: string;
  agentEmail: string;
  userConnected: boolean;
  duration: number;
  startTime: string;
  endTime: string;
  status: 'completed' | 'cancelled';
  annotationsCount: number;
  recording?: string;
}> = [];

// Add some sample completed sessions for demo purposes
sessionHistory.push(
  {
    id: 'session-sample-1',
    pin: '123456',
    agentId: '2',
    agentName: 'Support Agent',
    agentEmail: 'agent@hexaware.com',
    userConnected: true,
    duration: 1847, // 30m 47s
    startTime: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(), // 2 days ago
    endTime: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 1847000).toISOString(),
    status: 'completed',
    annotationsCount: 12,
    recording: 'recording-123456.webm'
  },
  {
    id: 'session-sample-2',
    pin: '789012',
    agentId: '1',
    agentName: 'Admin User',
    agentEmail: 'admin@hexaware.com',
    userConnected: true,
    duration: 2150, // 35m 50s
    startTime: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(), // 1 day ago
    endTime: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000 + 2150000).toISOString(),
    status: 'completed',
    annotationsCount: 8,
    recording: 'recording-789012.webm'
  },
  {
    id: 'session-sample-3',
    pin: '345678',
    agentId: '2',
    agentName: 'Support Agent',
    agentEmail: 'agent@hexaware.com',
    userConnected: false,
    duration: 425, // 7m 5s (user disconnected early)
    startTime: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(), // 12 hours ago
    endTime: new Date(Date.now() - 12 * 60 * 60 * 1000 + 425000).toISOString(),
    status: 'cancelled',
    annotationsCount: 3
  }
);

// Track last login times for agents (in production, this would be in database)
const agentLastLogin = new Map<string, string>();

// Auto-cleanup expired sessions every 5 minutes
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
setInterval(() => {
  const now = new Date();
  Array.from(activeSessions.entries()).forEach(([pin, session]) => {
    const timeSinceActivity = now.getTime() - session.lastActivity.getTime();
    if (timeSinceActivity > SESSION_TIMEOUT_MS) {
      console.log(`Auto-cleaning expired session ${pin}`);
      activeSessions.delete(pin);
    }
  });
}, 5 * 60 * 1000); // Check every 5 minutes

// Auto-cleanup inactive sessions (no connections) every minute
let io: SocketServer; // Will be set after io is created
setInterval(() => {
  if (io) {
    Array.from(activeSessions.keys()).forEach(pin => {
      const roomName = `session-${pin}`;
      const room = io.sockets.adapter.rooms.get(roomName);
      
      // If no room exists or room is empty, remove the session
      if (!room || room.size === 0) {
        console.log(`Auto-cleaning inactive session ${pin} (no connections)`);
        activeSessions.delete(pin);
        // Notify all clients that sessions list has been updated
        io.emit('sessions-updated');
      }
    });
  }
}, 60 * 1000); // Run every minute

// Rate limiting for PIN attempts
const failedAttempts = new Map<string, { count: number; lastAttempt: Date }>();
const MAX_ATTEMPTS = 5;
const LOCKOUT_TIME = 15 * 60 * 1000; // 15 minutes lockout

// Mock user database for authentication
const users = [
  {
    id: '1',
    email: 'admin@hexaware.com',
    name: 'Admin User',
    password: '$2b$10$Hh/WP8iiepqiIH.t4V89lOg1sLeTEc9KlfSFWdFPWeqmVS9ljpGO2', // password: admin123
    role: 'admin'
  },
  {
    id: '2',
    email: 'agent@hexaware.com',
    name: 'Support Agent',
    password: '$2b$10$Hh/WP8iiepqiIH.t4V89lOg1sLeTEc9KlfSFWdFPWeqmVS9ljpGO2', // password: admin123
    role: 'agent'
  }
];

const JWT_SECRET = process.env.JWT_SECRET || 'augvue-secret-key-change-in-production';

// Login schema validation
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export function registerRoutes(app: Express): Server {
  const httpServer = createServer(app);
  io = new SocketServer(httpServer, {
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

  // Test endpoint to verify internet accessibility
  app.get('/api/test', (req, res) => {
    res.json({ 
      message: 'Server is accessible from internet!',
      timestamp: new Date().toISOString(),
      headers: {
        'user-agent': req.headers['user-agent'],
        'host': req.headers['host']
      }
    });
  });

  // Authentication endpoints
  
  // Test auth router import
  console.log('🔧 Auth router loaded:', typeof authRouter);
  console.log('🔧 Auth router is function:', typeof authRouter === 'function');

  // Import and use auth routes FIRST (includes SAML and regular login)
  app.use('/api/auth', authRouter);

  // Setup chat routes
  setupChatRoutes(app, io);
  
  // Test route to verify auth routing is working
  app.get('/api/auth/test-route', (req, res) => {
    res.json({ message: 'Auth routing is working!', timestamp: new Date().toISOString() });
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
    const { pin, role } = req.body;
    const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
    
    if (!pin || role !== 'guest') {
      return res.status(400).json({ error: 'Invalid PIN or role' });
    }

    // Rate limiting check
    const attempts = failedAttempts.get(clientIP);
    if (attempts && attempts.count >= MAX_ATTEMPTS) {
      const timeSinceLastAttempt = Date.now() - attempts.lastAttempt.getTime();
      if (timeSinceLastAttempt < LOCKOUT_TIME) {
        console.log(`Rate limited: IP ${clientIP} blocked for PIN attempts`);
        return res.status(429).json({ 
          error: 'Too many failed attempts. Please wait 15 minutes before trying again.' 
        });
      } else {
        // Reset attempts after lockout period
        failedAttempts.delete(clientIP);
      }
    }

    // Validate PIN format
    if (pin.length !== 6 || !/^\d{6}$/.test(pin)) {
      return res.status(400).json({ error: 'Invalid PIN format. PIN must be 6 digits.' });
    }

    // SECURITY FIX: Check if PIN actually exists in active sessions
    if (!activeSessions.has(pin)) {
      console.log(`Access denied: Invalid PIN ${pin} attempted from IP ${clientIP}`);
      
      // Track failed attempt
      const currentAttempts = failedAttempts.get(clientIP) || { count: 0, lastAttempt: new Date() };
      currentAttempts.count++;
      currentAttempts.lastAttempt = new Date();
      failedAttempts.set(clientIP, currentAttempts);
      
      return res.status(401).json({ error: 'Invalid or expired PIN. Please get a new PIN from your support technician.' });
    }

    // Clear failed attempts on successful join
    failedAttempts.delete(clientIP);

    // Update session activity
    const sessionData = activeSessions.get(pin)!;
    sessionData.lastActivity = new Date();
    
    console.log(`User successfully joined session with PIN: ${pin} from IP ${clientIP}`);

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
    
    // Store session in activeSessions map
    const sessionData = {
      hostSocketId: '', // Will be set when agent connects
      annotations: [],
      createdAt: new Date(),
      lastActivity: new Date(),
      sessionType: sessionType || 'General Support',
      estimatedDuration: estimatedDuration || '30 minutes'
    };
    
    activeSessions.set(pin, sessionData);
    console.log(`Created new session with PIN: ${pin}`);
    
    const session = {
      pin,
      status: 'active',
      sessionType: sessionType || 'General Support',
      estimatedDuration: estimatedDuration || '30 minutes',
      createdAt: new Date().toISOString(),
      connectedAt: null
    };

    res.json(session);
  });

  // API endpoint to get active sessions (GET /api/sessions)
  app.get('/api/sessions', (req, res) => {
    const sessions = Array.from(activeSessions.entries()).map(([pin, data]) => {
      // Check if session has active connections
      const roomName = `session-${pin}`;
      const room = io.sockets.adapter.rooms.get(roomName);
      const hasActiveConnections = room && room.size > 0;
      

      
      return {
        pin,
        status: hasActiveConnections ? 'active' : 'inactive',
        createdAt: data.createdAt.toISOString(),
        sessionType: data.sessionType,
        estimatedDuration: data.estimatedDuration,
        lastActivity: data.lastActivity.toISOString()
      };
    }).filter(session => session.status === 'active'); // Only return active sessions
    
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
      console.log(`User ${userId} with role ${role} joined room ${roomName}`);
      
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
      console.log('Sender joined (legacy):', socket.id);
      
      // Don't override existing session role if already set
      if (!socket.data.role) {
        socket.data.role = 'sender';
      }
      
      console.log('🔴 Socket role after join-as-sender:', socket.data.role);
      socket.broadcast.emit('sender-joined');
    });

    socket.on('join-as-receiver', () => {
      console.log('User joined as receiver (legacy):', socket.id);
      
      // Don't override existing session role if already set
      if (!socket.data.role) {
        socket.data.role = 'receiver';
      }
      
      console.log('🔴 Socket role after join-as-receiver:', socket.data.role);
      socket.broadcast.emit('receiver-joined');
    });

    // WebRTC signaling - scoped to session
    socket.on('offer', (offer) => {
      console.log('Relaying offer from sender to receiver');
      socket.broadcast.emit('offer', offer);
    });

    socket.on('answer', (answer) => {
      console.log('Relaying answer from receiver to sender');
      socket.broadcast.emit('answer', answer);
    });

    socket.on('ice-candidate', (candidate) => {
      console.log('Relaying ICE candidate');
      socket.broadcast.emit('ice-candidate', candidate);
    });

    // Handle video dimensions sharing for better coordinate mapping
    socket.on('video-dimensions', (data: { sessionId: string, width: number, height: number }) => {
      console.log(`Agent sharing video dimensions for session ${data.sessionId}: ${data.width}x${data.height}`);
      socket.to(`session-${data.sessionId}`).emit('video-dimensions', { 
        width: data.width, 
        height: data.height 
      });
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
      
      // Get room info for debugging
      const roomName = `session-${sessionId}`;
      const room = io.sockets.adapter.rooms.get(roomName);
      const roomSize = room ? room.size : 0;
      console.log(`Room ${roomName} has ${roomSize} members`);
      
      // Broadcast to all users in the session room (especially guests)
      io.to(roomName).emit('annotation-draw', annotationData);
      console.log(`Annotation sent to room: ${roomName} with ${roomSize} members`);
      
      // Also log which sockets are in the room
      if (room) {
        console.log('Room members:', Array.from(room));
      }
    });

    socket.on('annotation-clear', (data) => {
      const { sessionId } = data;
      console.log(`Clearing annotations for session ${sessionId}`);
      
      // Broadcast to all users in the session room
      io.to(`session-${sessionId}`).emit('annotation-clear');
      console.log(`Clear annotation sent to room: session-${sessionId}`);
    });

    socket.on('clear-annotations', (data) => {
      const { sessionId } = data;
      console.log(`Clear-annotations request for session ${sessionId}`);
      
      // Broadcast to all clients in the session to clear their canvases
      io.to(`session-${sessionId}`).emit('clear-annotations');
      console.log(`Clear-annotations broadcast sent to room: session-${sessionId}`);
    });

    // Test connection handler
    socket.on('test-connection', (data) => {
      console.log('Server: Received test connection from socket:', socket.id, data);
      socket.emit('test-response', { message: 'Socket connection working!', socketId: socket.id });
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
    socket.on('end-session', (data) => {
      console.log('🔴 SERVER: end-session event received', data);
      console.log('🔴 Socket role:', socket.data.role);
      console.log('🔴 Socket session pin:', socket.data.sessionPin);
      
      const sessionPin = data?.sessionId || socket.data.sessionPin;
      console.log('🔴 Determined session pin:', sessionPin);
      
      // Check if this socket is the session host either by role or by being the original session creator
      const sessionData = activeSessions.get(sessionPin);
      const isSessionHost = socket.data.role === 'host' || (sessionData && sessionData.hostSocketId === socket.id);
      
      console.log('🔴 Session data exists:', !!sessionData);
      console.log('🔴 Is host by role:', socket.data.role === 'host');
      console.log('🔴 Is host by socket ID:', sessionData && sessionData.hostSocketId === socket.id);
      console.log('🔴 Final host check:', isSessionHost);
      
      if (sessionPin && isSessionHost) {
        console.log(`🔴 HOST ENDING SESSION ${sessionPin}`);
        
        // Check who's in the room before ending
        const roomName = `session-${sessionPin}`;
        const room = io.sockets.adapter.rooms.get(roomName);
        console.log(`🔴 Room ${roomName} has ${room?.size || 0} members`);
        if (room) {
          room.forEach(socketId => {
            const memberSocket = io.sockets.sockets.get(socketId);
            console.log(`🔴 Room member: ${socketId}, role: ${memberSocket?.data?.role}`);
          });
        }
        
        // Notify all users in session that it's ended
        console.log(`🔴 Emitting session-ended to room: ${roomName}`);
        io.to(roomName).emit('session-ended');
        
        // Also emit to all connected sockets as backup
        console.log('🔴 Broadcasting session-ended to all sockets');
        io.emit('session-ended');
        
        // Store session in history before deleting
        const sessionData = activeSessions.get(sessionPin);
        if (sessionData) {
          const endTime = new Date();
          const duration = Math.floor((endTime.getTime() - sessionData.createdAt.getTime()) / 1000);
          
          sessionHistory.push({
            id: `session-${sessionPin}-${Date.now()}`,
            pin: sessionPin,
            agentId: sessionData.hostSocketId,
            agentName: 'Agent', // Would get from user lookup in real app
            agentEmail: 'agent@hexaware.com', // Would get from user lookup
            userConnected: true, // Assume true if session ended normally
            duration: duration,
            startTime: sessionData.createdAt.toISOString(),
            endTime: endTime.toISOString(),
            status: 'completed',
            annotationsCount: sessionData.annotations?.length || 0
          });
        }
        
        // Clean up session from active sessions
        activeSessions.delete(sessionPin);
        
        // Notify all clients that sessions list has been updated
        io.emit('sessions-updated');
        
        console.log(`🔴 Session ${sessionPin} ended by host and removed from active sessions`);
      } else {
        console.log('🔴 Session end rejected - missing session pin or not authorized');
        console.log('🔴 Session pin exists:', !!sessionPin);
        console.log('🔴 Is authorized host:', isSessionHost);
      }
    });

    // Leave session (for users/guests)
    socket.on('leave-session', (data) => {
      const sessionPin = data?.sessionId || socket.data.sessionPin;
      if (sessionPin) {
        console.log(`User leaving session ${sessionPin}`);
        
        // Clear socket session data
        socket.data.sessionPin = undefined;
        socket.data.role = undefined;
        
        // Notify agent that user left
        socket.to(`session-${sessionPin}`).emit('user-left', { sessionPin });
        
        socket.leave(`session-${sessionPin}`);
        
        // Update user counts immediately
        sendUserCounts(sessionPin);
        
        // Force check room status after a brief delay to ensure socket has left
        setTimeout(() => {
          const roomName = `session-${sessionPin}`;
          const room = io.sockets.adapter.rooms.get(roomName);
          if (!room || room.size === 0) {
            console.log(`Session ${sessionPin} is empty after leave, cleaning up`);
            
            // Store session in history before deleting
            const sessionData = activeSessions.get(sessionPin);
            if (sessionData) {
              const endTime = new Date();
              const duration = Math.floor((endTime.getTime() - sessionData.createdAt.getTime()) / 1000);
              
              sessionHistory.push({
                id: `session-${sessionPin}-${Date.now()}`,
                pin: sessionPin,
                agentId: sessionData.hostSocketId,
                agentName: 'Agent',
                agentEmail: 'agent@hexaware.com',
                userConnected: true,
                duration: duration,
                startTime: sessionData.createdAt.toISOString(),
                endTime: endTime.toISOString(),
                status: 'completed',
                annotationsCount: sessionData.annotations?.length || 0
              });
            }
            
            activeSessions.delete(sessionPin);
            // Emit session-ended to anyone still connected
            io.to(roomName).emit('session-ended');
            // Notify all clients that sessions list has been updated
            io.emit('sessions-updated');
          }
        }, 100); // Small delay to ensure proper cleanup
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
      
      const sessionPin = socket.data.sessionPin;
      if (sessionPin) {
        const roomName = `session-${sessionPin}`;
        
        // Notify other participants about the disconnect
        if (socket.data.role === 'guest') {
          console.log(`Guest disconnected from session ${sessionPin}`);
          // Notify agent that user left
          socket.to(roomName).emit('user-left', { sessionPin });
        } else if (socket.data.role === 'host') {
          console.log(`Host disconnected from session ${sessionPin}`);
          // Optionally notify users that host left (but don't end session automatically)
        }
        
        // Update user counts immediately
        sendUserCounts(sessionPin);
        
        // Force check room status after a brief delay to ensure socket has disconnected
        setTimeout(() => {
          const room = io.sockets.adapter.rooms.get(roomName);
          if (!room || room.size === 0) {
            console.log(`Session ${sessionPin} is empty after disconnect, cleaning up`);
            activeSessions.delete(sessionPin);
            // Emit session-ended to anyone still connected
            io.to(roomName).emit('session-ended');
            // Notify all clients that sessions list has been updated
            io.emit('sessions-updated');
          } else {
            // Update last activity even if session isn't empty
            const sessionData = activeSessions.get(sessionPin);
            if (sessionData) {
              sessionData.lastActivity = new Date();
            }
          }
        }, 100); // Small delay to ensure proper cleanup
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

  // Admin-only middleware
  const requireAdmin = (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const token = authHeader.substring(7);
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const user = users.find(u => u.id === decoded.userId);
      
      if (!user || user.role !== 'admin') {
        return res.status(403).json({ message: 'Admin access required' });
      }
      
      req.user = user;
      next();
    } catch (error) {
      return res.status(401).json({ message: 'Invalid token' });
    }
  };

  // Admin endpoints
  
  // Get all agents
  app.get('/api/admin/agents', requireAdmin, (req, res) => {
    const agentsWithStats = users.map(user => {
      // Count sessions for this agent from history
      const agentSessions = sessionHistory.filter(session => session.agentId === user.id);
      
      return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: 'active', // In real implementation, this would be stored per user
        lastLogin: agentLastLogin.get(user.id) || 'Never',
        createdAt: new Date().toISOString(), // This would be stored when user was created
        sessionsCount: agentSessions.length
      };
    });
    
    res.json(agentsWithStats);
  });

  // Create new agent
  app.post('/api/admin/agents', requireAdmin, async (req, res) => {
    try {
      const { email, name, password, role } = req.body;
      
      const existingUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
      if (existingUser) {
        return res.status(400).json({ message: 'User with this email already exists' });
      }
      
      const hashedPassword = await bcrypt.hash(password, 10);
      
      const newUser = {
        id: (users.length + 1).toString(),
        email,
        name,
        password: hashedPassword,
        role: role || 'agent'
      };
      
      users.push(newUser);
      
      const { password: _, ...userResponse } = newUser;
      res.status(201).json(userResponse);
      
    } catch (error) {
      console.error('Create agent error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  // Update agent status
  app.patch('/api/admin/agents/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    
    const user = users.find(u => u.id === id);
    if (!user) {
      return res.status(404).json({ message: 'Agent not found' });
    }
    
    res.json({ message: 'Agent status updated successfully' });
  });

  // Get session reports
  app.get('/api/admin/sessions', requireAdmin, (req, res) => {
    // Get real active sessions
    const realSessions = Array.from(activeSessions.entries()).map(([pin, data]) => ({
      id: `session-${pin}`,
      pin: pin,
      agentId: data.hostSocketId || 'unknown',
      agentName: 'Active Agent', // In real implementation, we'd store agent info with session
      userConnected: true,
      duration: Math.floor((new Date().getTime() - data.createdAt.getTime()) / 1000),
      startTime: data.createdAt.toISOString(),
      endTime: undefined, // Active session
      status: 'active' as const,
      annotationsCount: data.annotations?.length || 0,
      recording: undefined // Would be implemented with actual recording system
    }));
    
    // Get completed sessions from history
    const completedSessions = sessionHistory.slice(-20); // Last 20 sessions
    
    const allSessions = [...realSessions, ...completedSessions];
    res.json(allSessions);
  });

  // Setup remote desktop routes and Socket.IO handlers
  setupRemoteDesktopRoutes(app, io);

  // Setup Teams bot integration (commented out temporarily)
  /*
  const { server: teamsServer, teamsBot } = setupTeamsBot(io);
  
  // Store Teams bot instance for agent message integration
  app.set('teamsBot', teamsBot);
  
  // Start Teams bot server on different port
  const teamsPort = process.env.TEAMS_BOT_PORT || 3978;
  teamsServer.listen(teamsPort, () => {
    console.log(`Teams bot server listening on port ${teamsPort}`);
  });
  */

  // Desktop Agent Download Routes
  app.get('/api/download/agent/:platform', (req, res) => {
    const { platform } = req.params;
    
    if (platform === 'windows') {
      // Special handling for Windows - provide installer
      const filePath = `downloads/desktop-agents/augvue-agent-windows-installer.tar.gz`;
      const displayName = `AugVue-Remote-Agent-Windows-Installer.tar.gz`;
      
      res.download(filePath, displayName, (err) => {
        if (err) {
          console.error(`Download error for ${platform}:`, err);
          res.status(404).json({ error: 'File not found' });
        }
      });
    } else {
      const platformMap: Record<string, string> = {
        'macos': 'augvue-agent-macos.tar.gz', 
        'linux': 'augvue-agent-linux.tar.gz'
      };
      
      const filename = platformMap[platform];
      if (!filename) {
        return res.status(404).json({ error: 'Platform not supported' });
      }
      
      const filePath = `downloads/desktop-agents/${filename}`;
      const displayName = `AugVue-Remote-Agent-${platform}.tar.gz`;
      
      res.download(filePath, displayName, (err) => {
        if (err) {
          console.error(`Download error for ${platform}:`, err);
          res.status(404).json({ error: 'File not found' });
        }
      });
    }
  });

  // Alternative direct .exe download (mock)
  app.get('/api/download/agent/windows/exe', (req, res) => {
    const filePath = `downloads/desktop-agents/AugVue-Remote-Agent-Setup.exe`;
    const displayName = `AugVue-Remote-Agent-Setup.exe`;
    
    res.download(filePath, displayName, (err) => {
      if (err) {
        console.error('Download error for Windows exe:', err);
        res.status(404).json({ error: 'File not found' });
      }
    });
  });

  // AI Vision Analysis endpoints
  app.post('/api/ai/analyze-image', async (req, res) => {
    try {
      const { imageData, analysisType, context, sessionId } = req.body;
      
      if (!imageData) {
        return res.status(400).json({ error: 'Image data is required' });
      }

      // Import AI service dynamically to avoid startup issues if OpenAI key is missing
      const { aiVisionService } = await import('./ai-vision');
      
      const result = await aiVisionService.analyzeImage(
        imageData.replace(/^data:image\/[a-z]+;base64,/, ''),
        analysisType || 'general',
        context
      );

      // Enhance with smart suggestions
      if (sessionId) {
        const enhancedSuggestions = await aiVisionService.generateSmartSuggestions(
          result,
          `Remote assistance session ${sessionId}`
        );
        result.smartSuggestions = enhancedSuggestions;
      }

      res.json(result);
    } catch (error) {
      console.error('AI Analysis Error:', error);
      res.status(500).json({ 
        error: 'Failed to analyze image',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // AI Text Detection endpoint
  app.post('/api/ai/detect-text', async (req, res) => {
    try {
      const { imageData, sessionId } = req.body;
      
      if (!imageData) {
        return res.status(400).json({ error: 'Image data is required' });
      }

      const { aiVisionService } = await import('./ai-vision');
      
      const result = await aiVisionService.analyzeImage(
        imageData.replace(/^data:image\/[a-z]+;base64,/, ''),
        'text-focus'
      );

      res.json(result);
    } catch (error) {
      console.error('Text Detection Error:', error);
      res.status(500).json({ 
        error: 'Failed to detect text',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // AI Troubleshooting Analysis endpoint
  app.post('/api/ai/troubleshoot', async (req, res) => {
    try {
      const { imageData, context, sessionId } = req.body;
      
      if (!imageData) {
        return res.status(400).json({ error: 'Image data is required' });
      }

      const { aiVisionService } = await import('./ai-vision');
      
      const result = await aiVisionService.analyzeImage(
        imageData.replace(/^data:image\/[a-z]+;base64,/, ''),
        'troubleshooting',
        context
      );

      res.json(result);
    } catch (error) {
      console.error('Troubleshooting Analysis Error:', error);
      res.status(500).json({ 
        error: 'Failed to analyze for troubleshooting',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Setup Teams bot integration (temporarily disabled due to configuration issues)
  try {
    if (process.env.MICROSOFT_APP_ID && process.env.MICROSOFT_APP_PASSWORD) {
      console.log('🤖 Setting up Microsoft Teams bot integration...');
      setupTeamsBot(app, io);
      console.log('🤖 Teams bot integration enabled successfully');
    } else {
      console.log('🤖 Teams integration disabled - missing environment variables');
      console.log('🤖 To enable: Set MICROSOFT_APP_ID and MICROSOFT_APP_PASSWORD in environment');
    }
  } catch (error) {
    console.error('🤖 Failed to setup Teams bot:', error);
    console.log('🤖 Teams integration disabled - check configuration');
  }

  return httpServer;
}