import type { Express } from "express";
import type { Server as SocketServer } from "socket.io";

// Store connected desktop agents
const connectedAgents: Map<string, {
  socketId: string;
  deviceInfo: {
    id: string;
    name: string;
    platform: string;
    version: string;
    ip: string;
    screenResolution?: string;
    cpuUsage?: string;
    memoryUsage?: string;
  };
  status: 'online' | 'busy' | 'offline';
  remoteControlEnabled: boolean;
  connectedAt: Date;
  lastActivity: Date;
  currentSession?: string;
}> = new Map();

// Store active remote control sessions
const remoteControlSessions: Map<string, {
  sessionId: string;
  agentSocketId: string;
  deviceId: string;
  agentId: string;
  agentName: string;
  startedAt: Date;
  status: 'active' | 'paused' | 'ended';
}> = new Map();

export function setupRemoteDesktopRoutes(app: Express, io: SocketServer) {
  // REST API Routes

  // Get all connected devices
  app.get('/api/remote-desktop/devices', (req, res) => {
    const devices = Array.from(connectedAgents.values()).map(agent => ({
      id: agent.deviceInfo.id,
      name: agent.deviceInfo.name,
      platform: agent.deviceInfo.platform,
      version: agent.deviceInfo.version,
      ip: agent.deviceInfo.ip,
      status: agent.status,
      remoteControlEnabled: agent.remoteControlEnabled,
      connectedAt: agent.connectedAt,
      lastActivity: agent.lastActivity,
      currentSession: agent.currentSession,
      screenResolution: agent.deviceInfo.screenResolution,
      cpuUsage: agent.deviceInfo.cpuUsage,
      memoryUsage: agent.deviceInfo.memoryUsage
    }));

    res.json({ devices });
  });

  // Get active remote control sessions
  app.get('/api/remote-desktop/sessions', (req, res) => {
    const sessions = Array.from(remoteControlSessions.values()).map(session => ({
      sessionId: session.sessionId,
      deviceId: session.deviceId,
      agentId: session.agentId,
      agentName: session.agentName,
      startedAt: session.startedAt,
      status: session.status,
      deviceInfo: connectedAgents.get(session.deviceId)?.deviceInfo
    }));

    res.json({ sessions });
  });

  // Request remote control of a device
  app.post('/api/remote-desktop/request-control', (req, res) => {
    const { deviceId, agentId, agentName } = req.body;
    
    const agent = connectedAgents.get(deviceId);
    if (!agent) {
      return res.status(404).json({ error: 'Device not found' });
    }

    if (agent.status === 'busy') {
      return res.status(409).json({ error: 'Device is currently busy' });
    }

    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Send request to desktop agent
    io.to(agent.socketId).emit('remote-control-request', {
      sessionId,
      agentId,
      agentName,
      requestedAt: new Date().toISOString()
    });

    // Store pending session
    remoteControlSessions.set(sessionId, {
      sessionId,
      agentSocketId: '', // Will be set when agent connects
      deviceId,
      agentId,
      agentName,
      startedAt: new Date(),
      status: 'active'
    });

    res.json({ sessionId, message: 'Remote control request sent to device' });
  });

  // End remote control session
  app.post('/api/remote-desktop/end-session', (req, res) => {
    const { sessionId } = req.body;
    
    const session = remoteControlSessions.get(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Notify both device and agent
    const agent = connectedAgents.get(session.deviceId);
    if (agent) {
      io.to(agent.socketId).emit('session-ended', { sessionId });
      agent.status = 'online';
      agent.currentSession = undefined;
    }

    if (session.agentSocketId) {
      io.to(session.agentSocketId).emit('session-ended', { sessionId });
    }

    // Update session status
    session.status = 'ended';
    remoteControlSessions.delete(sessionId);

    res.json({ message: 'Session ended successfully' });
  });

  // WebSocket Event Handlers
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Desktop agent registration
    socket.on('register-device', (deviceInfo) => {
      console.log('Device registered:', deviceInfo);
      
      connectedAgents.set(deviceInfo.id, {
        socketId: socket.id,
        deviceInfo,
        status: 'online',
        remoteControlEnabled: false,
        connectedAt: new Date(),
        lastActivity: new Date()
      });

      // Notify all connected agent interfaces about new device
      socket.broadcast.emit('device-connected', {
        deviceId: deviceInfo.id,
        deviceInfo,
        timestamp: new Date().toISOString()
      });
    });

    // Remote control status update from device
    socket.on('remote-control-status', (data) => {
      const { deviceId, enabled } = data;
      const agent = connectedAgents.get(deviceId);
      
      if (agent) {
        agent.remoteControlEnabled = enabled;
        agent.lastActivity = new Date();
        
        // Notify agent interfaces about status change
        socket.broadcast.emit('device-status-updated', {
          deviceId,
          remoteControlEnabled: enabled,
          timestamp: new Date().toISOString()
        });
      }
    });

    // Remote control response from device
    socket.on('remote-control-response', (data) => {
      const { deviceId, sessionId, allowed } = data;
      
      if (allowed) {
        const agent = connectedAgents.get(deviceId);
        if (agent) {
          agent.status = 'busy';
          agent.currentSession = sessionId;
        }

        // Notify the requesting agent
        socket.broadcast.emit('remote-control-approved', {
          sessionId,
          deviceId,
          timestamp: new Date().toISOString()
        });
      } else {
        // Remove the session if denied
        remoteControlSessions.delete(sessionId);
        
        socket.broadcast.emit('remote-control-denied', {
          sessionId,
          deviceId,
          timestamp: new Date().toISOString()
        });
      }
    });

    // Agent interface connection for remote control
    socket.on('join-remote-session', (data) => {
      const { sessionId, agentId } = data;
      const session = remoteControlSessions.get(sessionId);
      
      if (session) {
        session.agentSocketId = socket.id;
        socket.join(`session_${sessionId}`);
        
        socket.emit('session-joined', {
          sessionId,
          deviceId: session.deviceId,
          timestamp: new Date().toISOString()
        });
      }
    });

    // Mouse events for remote control
    socket.on('mouse-event', (data) => {
      const { sessionId, ...mouseData } = data;
      const session = remoteControlSessions.get(sessionId);
      
      if (session && session.status === 'active') {
        const agent = connectedAgents.get(session.deviceId);
        if (agent) {
          io.to(agent.socketId).emit('mouse-event', mouseData);
        }
      }
    });

    // Keyboard events for remote control
    socket.on('keyboard-event', (data) => {
      const { sessionId, ...keyboardData } = data;
      const session = remoteControlSessions.get(sessionId);
      
      if (session && session.status === 'active') {
        const agent = connectedAgents.get(session.deviceId);
        if (agent) {
          io.to(agent.socketId).emit('keyboard-event', keyboardData);
        }
      }
    });

    // Screen capture request
    socket.on('request-screen-capture', (data) => {
      const { sessionId } = data;
      const session = remoteControlSessions.get(sessionId);
      
      if (session && session.status === 'active') {
        const agent = connectedAgents.get(session.deviceId);
        if (agent) {
          io.to(agent.socketId).emit('screen-capture-request');
        }
      }
    });

    // Screen data from device
    socket.on('screen-data', (data) => {
      const { deviceId, ...screenData } = data;
      const agent = connectedAgents.get(deviceId);
      
      if (agent && agent.currentSession) {
        const session = remoteControlSessions.get(agent.currentSession);
        if (session && session.agentSocketId) {
          io.to(session.agentSocketId).emit('screen-update', screenData);
        }
      }
    });

    // File transfer events
    socket.on('file-transfer-request', (data) => {
      const { sessionId, type, fileName } = data;
      const session = remoteControlSessions.get(sessionId);
      
      if (session && session.status === 'active') {
        const agent = connectedAgents.get(session.deviceId);
        if (agent) {
          io.to(agent.socketId).emit('file-transfer-request', { type, fileName });
        }
      }
    });

    socket.on('file-data', (data) => {
      const { deviceId, ...fileData } = data;
      const agent = connectedAgents.get(deviceId);
      
      if (agent && agent.currentSession) {
        const session = remoteControlSessions.get(agent.currentSession);
        if (session && session.agentSocketId) {
          io.to(session.agentSocketId).emit('file-received', fileData);
        }
      }
    });

    // System information updates
    socket.on('system-info-update', (data) => {
      const { deviceId, cpuUsage, memoryUsage, screenResolution } = data;
      const agent = connectedAgents.get(deviceId);
      
      if (agent) {
        agent.deviceInfo.cpuUsage = cpuUsage;
        agent.deviceInfo.memoryUsage = memoryUsage;
        agent.deviceInfo.screenResolution = screenResolution;
        agent.lastActivity = new Date();
        
        // Broadcast updated info to agent interfaces
        socket.broadcast.emit('system-info-updated', {
          deviceId,
          cpuUsage,
          memoryUsage,
          screenResolution,
          timestamp: new Date().toISOString()
        });
      }
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
      
      // Find and remove disconnected device
      for (const [deviceId, agent] of Array.from(connectedAgents.entries())) {
        if (agent.socketId === socket.id) {
          // End any active sessions
          if (agent.currentSession) {
            const session = remoteControlSessions.get(agent.currentSession);
            if (session && session.agentSocketId) {
              io.to(session.agentSocketId).emit('device-disconnected', {
                deviceId,
                sessionId: agent.currentSession
              });
            }
            remoteControlSessions.delete(agent.currentSession);
          }
          
          connectedAgents.delete(deviceId);
          
          // Notify agent interfaces about device disconnection
          socket.broadcast.emit('device-disconnected', {
            deviceId,
            timestamp: new Date().toISOString()
          });
          
          break;
        }
      }
      
      // Check if this was an agent interface disconnection
      for (const [sessionId, session] of Array.from(remoteControlSessions.entries())) {
        if (session.agentSocketId === socket.id) {
          // Notify device that agent disconnected
          const agent = connectedAgents.get(session.deviceId);
          if (agent) {
            agent.status = 'online';
            agent.currentSession = undefined;
            io.to(agent.socketId).emit('agent-disconnected', { sessionId });
          }
          
          remoteControlSessions.delete(sessionId);
          break;
        }
      }
    });
  });

  // Periodic cleanup of inactive sessions
  setInterval(() => {
    const now = new Date();
    const timeout = 5 * 60 * 1000; // 5 minutes timeout
    
    // Clean up inactive devices
    for (const [deviceId, agent] of Array.from(connectedAgents.entries())) {
      if (now.getTime() - agent.lastActivity.getTime() > timeout) {
        console.log(`Cleaning up inactive device: ${deviceId}`);
        connectedAgents.delete(deviceId);
        
        // End any active sessions
        if (agent.currentSession) {
          remoteControlSessions.delete(agent.currentSession);
        }
      }
    }
    
    // Clean up orphaned sessions
    for (const [sessionId, session] of Array.from(remoteControlSessions.entries())) {
      if (!connectedAgents.has(session.deviceId)) {
        console.log(`Cleaning up orphaned session: ${sessionId}`);
        remoteControlSessions.delete(sessionId);
      }
    }
  }, 60000); // Run every minute
}