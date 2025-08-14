import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { Server as SocketIOServer } from "socket.io";
import { storage } from "./storage";
import { insertSessionSchema, insertAnnotationSchema } from "@shared/schema";
import { z } from "zod";

interface WebSocketClient extends WebSocket {
  sessionId?: string;
  role?: 'admin' | 'user';
  userId?: string;
  roomId?: string;
}

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

  // WebSocket server for real-time communication
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Socket.IO server for video calling
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  const sessionClients = new Map<string, Set<WebSocketClient>>();

  // Broadcast to all clients in a session
  const broadcastToSession = (sessionId: string, message: any, excludeClient?: WebSocketClient) => {
    const clients = sessionClients.get(sessionId);
    if (!clients) return;

    const messageStr = JSON.stringify(message);
    clients.forEach(client => {
      if (client !== excludeClient && client.readyState === WebSocket.OPEN) {
        client.send(messageStr);
      }
    });
  };

  wss.on('connection', (ws: WebSocketClient) => {
    console.log('New WebSocket connection');

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        console.log('WebSocket received message:', message.type, 'from role:', message.role || 'unknown');

        switch (message.type) {
          // Simple video call messages (no session management)
          case 'join-room':
            console.log('Simple video: User joining room:', message.roomId, 'as', message.role);
            ws.roomId = message.roomId;
            ws.role = message.role;
            break;

          case 'offer':
          case 'answer':
          case 'ice-candidate':
            console.log('Simple video: Forwarding', message.type, 'for room:', message.roomId);
            // Forward to all other clients in the same room
            wss.clients.forEach((client: WebSocketClient) => {
              if (client !== ws && 
                  client.readyState === WebSocket.OPEN && 
                  client.roomId === message.roomId) {
                client.send(JSON.stringify(message));
              }
            });
            break;
          case 'join-session':
            const { sessionId, role, userId } = message;
            
            // Verify session exists
            const session = await storage.getSession(sessionId);
            if (!session || session.status === 'expired') {
              ws.send(JSON.stringify({ type: 'error', message: 'Session not found or expired' }));
              return;
            }

            ws.sessionId = sessionId;
            ws.role = role;
            ws.userId = userId;

            // Add client to session
            if (!sessionClients.has(sessionId)) {
              sessionClients.set(sessionId, new Set());
            }
            sessionClients.get(sessionId)!.add(ws);

            // Update session status if both admin and user joined
            if (session.status === 'waiting') {
              await storage.updateSession(sessionId, { 
                status: 'active', 
                connectedAt: new Date(),
                userId: role === 'user' ? userId : session.userId
              });
            }

            // Notify other clients in session
            broadcastToSession(sessionId, {
              type: 'user-joined',
              role,
              userId
            }, ws);

            // Send current session state to new client
            const updatedSession = await storage.getSession(sessionId);
            ws.send(JSON.stringify({
              type: 'session-state',
              session: updatedSession
            }));

            break;

          case 'webrtc-signal':
            // Forward WebRTC signaling messages
            console.log('Forwarding WebRTC signal:', message.data?.type, 'from:', ws.role, 'in session:', ws.sessionId);
            if (ws.sessionId) {
              broadcastToSession(ws.sessionId, {
                type: 'webrtc-signal',
                data: message.data,
                from: ws.role
              }, ws);
            } else {
              console.error('WebSocket not in session, cannot forward WebRTC signal');
            }
            break;

          case 'freeze-screen':
            if (ws.sessionId && ws.role === 'admin') {
              const session = await storage.getSession(ws.sessionId);
              if (session) {
                await storage.updateSession(ws.sessionId, { isScreenFrozen: message.frozen });
                broadcastToSession(ws.sessionId, {
                  type: 'screen-frozen',
                  frozen: message.frozen
                });
              }
            }
            break;

          case 'annotation':
            if (ws.sessionId && ws.role === 'admin') {
              // Save annotation to storage
              await storage.createAnnotation({
                sessionId: ws.sessionId,
                type: message.annotationType,
                data: JSON.stringify(message.data)
              });

              // Broadcast to all clients in session
              broadcastToSession(ws.sessionId, {
                type: 'annotation',
                annotationType: message.annotationType,
                data: message.data
              });
            }
            break;

          case 'clear-annotations':
            if (ws.sessionId && ws.role === 'admin') {
              await storage.deleteAnnotationsBySession(ws.sessionId);
              broadcastToSession(ws.sessionId, {
                type: 'clear-annotations'
              });
            }
            break;

          case 'end-session':
            if (ws.sessionId) {
              await storage.updateSession(ws.sessionId, { 
                status: 'completed', 
                endedAt: new Date() 
              });
              broadcastToSession(ws.sessionId, {
                type: 'session-ended'
              });
            }
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
      }
    });

    ws.on('close', () => {
      // Remove client from session
      if (ws.sessionId) {
        const clients = sessionClients.get(ws.sessionId);
        if (clients) {
          clients.delete(ws);
          if (clients.size === 0) {
            sessionClients.delete(ws.sessionId);
          }
        }

        // Notify other clients
        broadcastToSession(ws.sessionId, {
          type: 'user-left',
          role: ws.role,
          userId: ws.userId
        });
      }
    });
  });

  // Socket.IO event handlers for video calling
  io.on('connection', (socket) => {
    console.log('Socket.IO: User connected');

    socket.on('join-room', (roomId) => {
      console.log(`Socket.IO: User joined room ${roomId}`);
      socket.join(roomId);
      socket.to(roomId).emit('user-joined');
    });

    socket.on('offer', (offer) => {
      console.log('Socket.IO: Forwarding offer');
      socket.broadcast.emit('offer', offer);
    });

    socket.on('answer', (answer) => {
      console.log('Socket.IO: Forwarding answer');
      socket.broadcast.emit('answer', answer);
    });

    socket.on('ice-candidate', (candidate) => {
      console.log('Socket.IO: Forwarding ICE candidate');
      socket.broadcast.emit('ice-candidate', candidate);
    });

    socket.on('disconnect', () => {
      console.log('Socket.IO: User disconnected');
      socket.broadcast.emit('user-left');
    });
  });

  // REST API routes
  
  // Create new session PIN
  app.post('/api/sessions', async (req, res) => {
    try {
      const data = insertSessionSchema.parse(req.body);
      const session = await storage.createSession(data);
      res.json(session);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: 'Invalid session data', errors: error.errors });
      } else {
        res.status(500).json({ message: 'Failed to create session' });
      }
    }
  });

  // Validate PIN and get session
  app.post('/api/sessions/validate-pin', async (req, res) => {
    try {
      const { pin } = req.body;
      
      if (!pin || pin.length !== 6) {
        return res.status(400).json({ message: 'Invalid PIN format' });
      }

      const session = await storage.getSessionByPin(pin);
      
      if (!session) {
        return res.status(404).json({ message: 'Invalid PIN' });
      }

      // Check if session is expired
      if (session.expiresAt < new Date()) {
        await storage.updateSession(session.id, { status: 'expired' });
        return res.status(410).json({ message: 'PIN has expired' });
      }

      res.json(session);
    } catch (error) {
      res.status(500).json({ message: 'Failed to validate PIN' });
    }
  });

  // Get active sessions
  app.get('/api/sessions/active', async (req, res) => {
    try {
      const sessions = await storage.getActiveSessions();
      res.json(sessions);
    } catch (error) {
      res.status(500).json({ message: 'Failed to get active sessions' });
    }
  });

  // Update session
  app.patch('/api/sessions/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      
      const session = await storage.updateSession(id, updates);
      
      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }

      res.json(session);
    } catch (error) {
      res.status(500).json({ message: 'Failed to update session' });
    }
  });

  // Get session annotations
  app.get('/api/sessions/:id/annotations', async (req, res) => {
    try {
      const { id } = req.params;
      const annotations = await storage.getAnnotationsBySession(id);
      res.json(annotations);
    } catch (error) {
      res.status(500).json({ message: 'Failed to get annotations' });
    }
  });

  // Clean up expired sessions periodically
  setInterval(async () => {
    try {
      const expiredSessions = await storage.getExpiredSessions();
      for (const session of expiredSessions) {
        await storage.deleteSession(session.id);
        
        // Notify clients that session expired
        const clients = sessionClients.get(session.id);
        if (clients) {
          clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({ type: 'session-expired' }));
            }
          });
          sessionClients.delete(session.id);
        }
      }
    } catch (error) {
      console.error('Failed to clean up expired sessions:', error);
    }
  }, 60000); // Check every minute

  return httpServer;
}
