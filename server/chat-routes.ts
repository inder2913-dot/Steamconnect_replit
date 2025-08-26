import type { Express } from "express";
import { eq, desc, and, inArray, or } from "drizzle-orm";
import { db } from "./db";
import {
  chatGroups,
  chats,
  chatMessages,
  chatFiles,
  cannedMessages,
  chatAgents,
  itsmTickets,
  insertChatGroupSchema,
  insertChatSchema,
  insertChatMessageSchema,
  insertCannedMessageSchema,
  insertChatAgentSchema,
  insertItsmTicketSchema,
  type Chat,
  type ChatMessage,
  type ChatGroup,
  type ItsmTicket
} from "@shared/schema";
import { ObjectStorageService } from "./objectStorage";
import multer from "multer";
import { randomUUID } from "crypto";

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

export function setupChatRoutes(app: Express, io: any) {
  // Get all chat groups
  app.get("/api/chat/groups", async (req, res) => {
    try {
      const groups = await db.query.chatGroups.findMany({
        where: eq(chatGroups.isActive, true),
        orderBy: [chatGroups.name]
      });
      res.json(groups);
    } catch (error) {
      console.error("Error fetching chat groups:", error);
      res.status(500).json({ error: "Failed to fetch chat groups" });
    }
  });

  // Create new chat group (admin only)
  app.post("/api/chat/groups", async (req, res) => {
    try {
      const groupData = insertChatGroupSchema.parse(req.body);
      const [group] = await db.insert(chatGroups).values(groupData).returning();
      res.json(group);
    } catch (error) {
      console.error("Error creating chat group:", error);
      res.status(500).json({ error: "Failed to create chat group" });
    }
  });

  // Get canned messages for a group
  app.get("/api/chat/groups/:groupId/canned-messages", async (req, res) => {
    try {
      const { groupId } = req.params;
      const messages = await db.query.cannedMessages.findMany({
        where: and(
          eq(cannedMessages.groupId, groupId),
          eq(cannedMessages.isActive, true)
        ),
        orderBy: [cannedMessages.title]
      });
      res.json(messages);
    } catch (error) {
      console.error("Error fetching canned messages:", error);
      res.status(500).json({ error: "Failed to fetch canned messages" });
    }
  });

  // Create canned message
  app.post("/api/chat/canned-messages", async (req, res) => {
    try {
      const messageData = insertCannedMessageSchema.parse(req.body);
      const [message] = await db.insert(cannedMessages).values(messageData).returning();
      res.json(message);
    } catch (error) {
      console.error("Error creating canned message:", error);
      res.status(500).json({ error: "Failed to create canned message" });
    }
  });

  // Start new chat
  app.post("/api/chat/start", async (req, res) => {
    try {
      const chatData = insertChatSchema.parse(req.body);
      
      // Create the chat
      const [chat] = await db.insert(chats).values(chatData).returning();

      // Get the full chat with group details
      const fullChat = await db.query.chats.findFirst({
        where: eq(chats.id, chat.id),
        with: {
          group: true
        }
      });

      if (fullChat) {
        // Broadcast new chat to all connected agents (simplified for testing)
        // In production, you'd filter by agent groups
        console.log('Broadcasting new chat to all agents:', fullChat.id);
        io.emit('new-chat-broadcast', fullChat);
        
        // Also emit to specific group
        io.emit(`new-chat-group-${chatData.groupId}`, fullChat);
      }

      res.json(fullChat);
    } catch (error) {
      console.error("Error starting chat:", error);
      res.status(500).json({ error: "Failed to start chat" });
    }
  });

  // Get chat by ID
  app.get("/api/chat/:chatId", async (req, res) => {
    try {
      const { chatId } = req.params;
      const chat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId),
        with: {
          group: true,
          assignedAgent: true,
          messages: {
            orderBy: [chatMessages.createdAt]
          },
          files: true
        }
      });

      if (!chat) {
        return res.status(404).json({ error: "Chat not found" });
      }

      res.json(chat);
    } catch (error) {
      console.error("Error fetching chat:", error);
      res.status(500).json({ error: "Failed to fetch chat" });
    }
  });

  // Get chats for agent (simplified to show all open chats for testing)
  app.get("/api/chat/agent/:agentId/chats", async (req, res) => {
    try {
      const { agentId } = req.params;
      const { status, groupId } = req.query;

      console.log(`Fetching chats for agent: ${agentId}`);

      // Show chats that are either:
      // 1. Open (unassigned) - agent can take these
      // 2. In progress and assigned to this agent - agent's active chats
      const chatList = await db.query.chats.findMany({
        with: {
          group: true,
          assignedAgent: true,
          messages: {
            orderBy: [desc(chatMessages.createdAt)],
            limit: 1
          }
        },
        orderBy: [desc(chats.lastMessageAt)]
      });

      // Filter to show relevant chats for this agent
      const filteredChats = chatList.filter(chat => {
        // Show open chats (unassigned)
        if (chat.status === 'open') {
          return true;
        }
        
        // Show in-progress chats assigned to this agent (for mock agents, check status)
        if (chat.status === 'in_progress') {
          // For mock agents, we can't use assignedAgentId due to FK constraint
          // So we'll show all in-progress chats for now
          // In production, you'd check: chat.assignedAgentId === agentId
          return true;
        }
        
        return false;
      });

      console.log(`Found ${filteredChats.length} chats for agent ${agentId}`);
      res.json(filteredChats);
    } catch (error) {
      console.error("Error fetching agent chats:", error);
      res.status(500).json({ error: "Failed to fetch chats" });
    }
  });

  // Assign chat to agent
  app.put("/api/chat/:chatId/assign", async (req, res) => {
    try {
      const { chatId } = req.params;
      const { agentId } = req.body;

      // For mock agents (testing), set assignedAgentId to null but change status
      // In production, you'd validate the agent exists in users table
      const updateData = agentId.startsWith('agent-') ? {
        status: 'in_progress',
        updatedAt: new Date()
        // Don't set assignedAgentId for mock agents to avoid FK constraint
      } : {
        assignedAgentId: agentId,
        status: 'in_progress', 
        updatedAt: new Date()
      };

      const [updatedChat] = await db
        .update(chats)
        .set(updateData)
        .where(eq(chats.id, chatId))
        .returning();

      // Get full chat details
      const fullChat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId),
        with: {
          group: true,
          assignedAgent: true
        }
      });

      // Notify user about assignment
      io.emit(`chat-assigned-${chatId}`, {
        chatId,
        agentId,
        agentName: fullChat?.assignedAgent?.username || 'Agent'
      });

      res.json(fullChat);
    } catch (error) {
      console.error("Error assigning chat:", error);
      res.status(500).json({ error: "Failed to assign chat" });
    }
  });

  // Close/End chat
  app.put("/api/chat/:chatId/close", async (req, res) => {
    try {
      const { chatId } = req.params;
      const { closedBy } = req.body; // 'agent' or 'user'

      const [updatedChat] = await db
        .update(chats)
        .set({ 
          status: 'closed',
          updatedAt: new Date()
        })
        .where(eq(chats.id, chatId))
        .returning();

      // Get full chat details
      const fullChat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId),
        with: {
          group: true,
          assignedAgent: true
        }
      });

      // Notify all parties about chat closure
      io.emit(`chat-closed-${chatId}`, {
        chatId,
        closedBy,
        status: 'closed'
      });

      res.json(fullChat);
    } catch (error) {
      console.error("Error closing chat:", error);
      res.status(500).json({ error: "Failed to close chat" });
    }
  });

  // Move chat to different group
  app.put("/api/chat/:chatId/move", async (req, res) => {
    try {
      const { chatId } = req.params;
      const { groupId } = req.body;

      const [updatedChat] = await db
        .update(chats)
        .set({ 
          groupId,
          assignedAgentId: null, // Unassign when moving
          updatedAt: new Date()
        })
        .where(eq(chats.id, chatId))
        .returning();

      // Get full chat details
      const fullChat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId),
        with: {
          group: true
        }
      });

      // Broadcast to new group agents
      const groupAgents = await db.query.chatAgents.findMany({
        where: and(
          eq(chatAgents.groupId, groupId),
          eq(chatAgents.isActive, true)
        )
      });

      groupAgents.forEach(chatAgent => {
        io.emit(`chat-moved-${chatAgent.agentId}`, fullChat);
      });

      res.json(fullChat);
    } catch (error) {
      console.error("Error moving chat:", error);
      res.status(500).json({ error: "Failed to move chat" });
    }
  });

  // Send message
  app.post("/api/chat/:chatId/messages", async (req, res) => {
    try {
      const { chatId } = req.params;
      const messageData = insertChatMessageSchema.parse({
        ...req.body,
        chatId: chatId
      });

      // Insert message
      const [message] = await db.insert(chatMessages).values(messageData).returning();

      // Update chat's last message time
      await db
        .update(chats)
        .set({ lastMessageAt: new Date() })
        .where(eq(chats.id, chatId));

      // Get chat details for broadcasting
      const chat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId),
        with: {
          group: true,
          assignedAgent: true
        }
      });

      if (chat) {
        // Broadcast message to all relevant parties
        io.emit(`new-message-${chatId}`, message);
        
        // If message is from user, notify agents
        if (messageData.senderType === 'user') {
          // Broadcast to all agents (simplified for testing)
          console.log('Broadcasting user message to all agents');
          io.emit('user-message-broadcast', {
            chatId,
            message,
            chat
          });
          
          // Also send to specific group agents
          const groupAgents = await db.query.chatAgents.findMany({
            where: and(
              eq(chatAgents.groupId, chat.groupId),
              eq(chatAgents.isActive, true)
            )
          });

          groupAgents.forEach(chatAgent => {
            io.emit(`user-message-${chatAgent.agentId}`, {
              chatId,
              message,
              chat
            });
          });
        }
      }

      res.json(message);
    } catch (error) {
      console.error("Error sending message:", error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  // File upload endpoint
  app.post("/api/chat/:chatId/upload", upload.single('file'), async (req, res) => {
    try {
      const { chatId } = req.params;
      const { uploadedBy, uploadedByType } = req.body;
      
      if (!req.file) {
        return res.status(400).json({ error: "No file provided" });
      }

      const objectStorageService = new ObjectStorageService();
      
      // Generate unique filename
      const fileExtension = req.file.originalname.split('.').pop();
      const uniqueFileName = `chat-${chatId}-${randomUUID()}.${fileExtension}`;
      
      // Get upload URL
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      
      // Upload file to object storage
      const response = await fetch(uploadURL, {
        method: 'PUT',
        body: req.file.buffer,
        headers: {
          'Content-Type': req.file.mimetype,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to upload file to storage');
      }

      // Save file record to database
      const [fileRecord] = await db.insert(chatFiles).values({
        chatId,
        fileName: uniqueFileName,
        originalName: req.file.originalname,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
        filePath: uploadURL.split('?')[0], // Remove query params
        uploadedBy,
        uploadedByType
      }).returning();

      // Create message for file share
      const fileMessage = await db.insert(chatMessages).values({
        chatId,
        senderId: uploadedBy,
        senderType: uploadedByType,
        senderName: uploadedByType === 'agent' ? 'Agent' : 'User',
        content: `Shared file: ${req.file.originalname}`,
        messageType: 'file',
        fileUrl: fileRecord.filePath,
        fileName: req.file.originalname,
        fileSize: req.file.size
      }).returning();

      // Update chat's last message time
      await db
        .update(chats)
        .set({ lastMessageAt: new Date() })
        .where(eq(chats.id, chatId));

      // Broadcast file message
      io.emit(`new-message-${chatId}`, fileMessage[0]);
      
      res.json({
        file: fileRecord,
        message: fileMessage[0]
      });
    } catch (error) {
      console.error("Error uploading file:", error);
      res.status(500).json({ error: "Failed to upload file" });
    }
  });

  // Update chat status
  app.put("/api/chat/:chatId/status", async (req, res) => {
    try {
      const { chatId } = req.params;
      const { status } = req.body;

      const [updatedChat] = await db
        .update(chats)
        .set({ 
          status,
          updatedAt: new Date()
        })
        .where(eq(chats.id, chatId))
        .returning();

      // Notify all parties about status change
      io.emit(`chat-status-${chatId}`, { chatId, status });

      res.json(updatedChat);
    } catch (error) {
      console.error("Error updating chat status:", error);
      res.status(500).json({ error: "Failed to update chat status" });
    }
  });

  // Get agent groups
  app.get("/api/chat/agent/:agentId/groups", async (req, res) => {
    try {
      const { agentId } = req.params;
      
      const agentGroupsData = await db.query.chatAgents.findMany({
        where: and(
          eq(chatAgents.agentId, agentId),
          eq(chatAgents.isActive, true)
        ),
        with: {
          group: true
        }
      });

      const groups = agentGroupsData.map(ag => ag.group);
      res.json(groups);
    } catch (error) {
      console.error("Error fetching agent groups:", error);
      res.status(500).json({ error: "Failed to fetch agent groups" });
    }
  });

  // Assign agent to group
  app.post("/api/chat/agent-groups", async (req, res) => {
    try {
      const assignmentData = insertChatAgentSchema.parse(req.body);
      const [assignment] = await db.insert(chatAgents).values(assignmentData).returning();
      res.json(assignment);
    } catch (error) {
      console.error("Error assigning agent to group:", error);
      res.status(500).json({ error: "Failed to assign agent to group" });
    }
  });

  // ITSM Integration endpoints
  app.get("/api/chat/:chatId/itsm", async (req, res) => {
    try {
      const { chatId } = req.params;
      
      const chat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId)
      });

      if (!chat) {
        return res.status(404).json({ error: "Chat not found" });
      }

      // Return ITSM metadata
      const metadata = chat.metadata as any;
      res.json({
        ticketId: metadata?.ticketId || null,
        ticketUrl: metadata?.ticketUrl || null,
        priority: chat.priority,
        status: chat.status,
        metadata: chat.metadata
      });
    } catch (error) {
      console.error("Error fetching ITSM data:", error);
      res.status(500).json({ error: "Failed to fetch ITSM data" });
    }
  });

  // Update ITSM integration
  app.put("/api/chat/:chatId/itsm", async (req, res) => {
    try {
      const { chatId } = req.params;
      const { ticketId, ticketUrl, priority, metadata } = req.body;

      const [updatedChat] = await db
        .update(chats)
        .set({
          priority: priority || undefined,
          metadata: metadata || {},
          updatedAt: new Date()
        })
        .where(eq(chats.id, chatId))
        .returning();

      res.json(updatedChat);
    } catch (error) {
      console.error("Error updating ITSM data:", error);
      res.status(500).json({ error: "Failed to update ITSM data" });
    }
  });

  // ===== ITSM TICKET ROUTES =====

  // Create new ITSM ticket
  app.post("/api/itsm/tickets", async (req, res) => {
    try {
      const ticketData = insertItsmTicketSchema.parse(req.body);
      
      // Generate ticket number
      const ticketCount = await db.$count(itsmTickets);
      const ticketNumber = `INC-${(ticketCount + 1).toString().padStart(6, '0')}`;
      
      const [ticket] = await db.insert(itsmTickets).values({
        ...ticketData,
        ticketNumber,
        status: 'open'
      }).returning();
      
      res.json(ticket);
    } catch (error) {
      console.error("Error creating ITSM ticket:", error);
      res.status(500).json({ error: "Failed to create ITSM ticket" });
    }
  });

  // Get user's previous tickets
  app.get("/api/itsm/user/:userId/tickets", async (req, res) => {
    try {
      const { userId } = req.params;
      const tickets = await db.query.itsmTickets.findMany({
        where: or(
          eq(itsmTickets.requestedFor, userId),
          eq(itsmTickets.requestedBy, userId)
        ),
        orderBy: [desc(itsmTickets.createdAt)],
        limit: 10
      });
      res.json(tickets);
    } catch (error) {
      console.error("Error fetching user tickets:", error);
      res.status(500).json({ error: "Failed to fetch user tickets" });
    }
  });

  // Get user's previous chats
  app.get("/api/chat/user/:userId/previous-chats", async (req, res) => {
    try {
      const { userId } = req.params;
      const previousChats = await db.query.chats.findMany({
        where: and(
          eq(chats.userId, userId),
          inArray(chats.status, ['resolved', 'closed'])
        ),
        orderBy: [desc(chats.createdAt)],
        limit: 10
      });
      res.json(previousChats);
    } catch (error) {
      console.error("Error fetching user's previous chats:", error);
      res.status(500).json({ error: "Failed to fetch user's previous chats" });
    }
  });
}