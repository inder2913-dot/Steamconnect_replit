import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, boolean, integer, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Annotation system with normalized coordinates (0-1 range)
export const annotationSchema = z.object({
  id: z.string(),
  type: z.enum(['pen', 'highlighter', 'text', 'circle', 'square', 'arrow', 'numbered-arrow', 'clear', 'freeze', 'unfreeze']),
  // Legacy canvas coordinates for backward compatibility
  points: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
  center: z.object({ x: z.number(), y: z.number() }).optional(),
  startPoint: z.object({ x: z.number(), y: z.number() }).optional(),
  endPoint: z.object({ x: z.number(), y: z.number() }).optional(),
  radius: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  // Normalized coordinates (0-1 range) for cross-device compatibility
  nx: z.number().optional(), // Normalized center X (circle)
  ny: z.number().optional(), // Normalized center Y (circle)  
  nr: z.number().optional(), // Normalized radius (circle)
  nStartX: z.number().optional(), // Normalized start X (square, arrow, text)
  nStartY: z.number().optional(), // Normalized start Y (square, arrow, text)
  nEndX: z.number().optional(), // Normalized end X (arrow)
  nEndY: z.number().optional(), // Normalized end Y (arrow)
  nWidth: z.number().optional(), // Normalized width (square)
  nHeight: z.number().optional(), // Normalized height (square)
  vW: z.number().optional(), // Video width at time of creation
  vH: z.number().optional(), // Video height at time of creation
  // Annotation properties
  color: z.string().default('#ff0000'),
  size: z.number().default(3),
  text: z.string().optional(),
  fontSize: z.number().optional(),
  number: z.number().optional(), // For numbered arrows
  originalTool: z.string().optional(), // Track original tool for rendering
  sessionId: z.string(),
  timestamp: z.number().default(() => Date.now())
});

export type Annotation = z.infer<typeof annotationSchema>;

// Chat System Tables

export const chatGroups = pgTable("chat_groups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(),
  description: text("description"),
  color: text("color").default('#3B82F6'),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow()
});

export const chats = pgTable("chats", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  groupId: varchar("group_id").notNull().references(() => chatGroups.id),
  userId: text("user_id").notNull(), // User identifier (can be email, username, etc.)
  userEmail: text("user_email"),
  userName: text("user_name"),
  subject: text("subject").notNull(),
  status: text("status").notNull().default('open'), // open, in_progress, resolved, closed
  priority: text("priority").default('medium'), // low, medium, high, urgent
  assignedAgentId: varchar("assigned_agent_id").references(() => users.id),
  lastMessageAt: timestamp("last_message_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  metadata: jsonb("metadata") // For ITSM integration data
});

export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  chatId: varchar("chat_id").notNull().references(() => chats.id),
  senderId: text("sender_id").notNull(), // Can be user ID or agent ID
  senderType: text("sender_type").notNull(), // 'user' or 'agent'
  senderName: text("sender_name").notNull(),
  content: text("content").notNull(),
  messageType: text("message_type").default('text'), // text, file, system
  fileUrl: text("file_url"), // For file attachments
  fileName: text("file_name"),
  fileSize: integer("file_size"),
  isRead: boolean("is_read").default(false),
  isCannedMessage: boolean("is_canned_message").default(false),
  createdAt: timestamp("created_at").defaultNow()
});

export const chatFiles = pgTable("chat_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  chatId: varchar("chat_id").notNull().references(() => chats.id),
  messageId: varchar("message_id").references(() => chatMessages.id),
  fileName: text("file_name").notNull(),
  originalName: text("original_name").notNull(),
  fileSize: integer("file_size").notNull(),
  mimeType: text("mime_type").notNull(),
  filePath: text("file_path").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  uploadedByType: text("uploaded_by_type").notNull(), // 'user' or 'agent'
  createdAt: timestamp("created_at").defaultNow()
});

export const cannedMessages = pgTable("canned_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  groupId: varchar("group_id").references(() => chatGroups.id),
  title: text("title").notNull(),
  content: text("content").notNull(),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow()
});

export const chatAgents = pgTable("chat_agents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  agentId: varchar("agent_id").notNull().references(() => users.id),
  groupId: varchar("group_id").notNull().references(() => chatGroups.id),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow()
});

// ITSM Tickets Table
export const itsmTickets = pgTable("itsm_tickets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ticketNumber: text("ticket_number").notNull().unique(),
  type: text("type").notNull(), // 'incident' or 'service_request'
  title: text("title").notNull(),
  description: text("description").notNull(),
  priority: text("priority").notNull().default('medium'), // low, medium, high, urgent
  status: text("status").notNull().default('new'), // new, in_progress, resolved, closed
  category: text("category"),
  subcategory: text("subcategory"),
  requestedFor: text("requested_for").notNull(), // User ID or email
  requestedBy: text("requested_by").notNull(), // User ID or email
  assignedTo: text("assigned_to"), // Agent ID
  chatId: varchar("chat_id").references(() => chats.id), // Link to originating chat
  dueDate: timestamp("due_date"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  metadata: jsonb("metadata") // Additional ITSM system data
});

// Relations
export const chatGroupsRelations = relations(chatGroups, ({ many }) => ({
  chats: many(chats),
  cannedMessages: many(cannedMessages),
  agents: many(chatAgents)
}));

export const chatsRelations = relations(chats, ({ one, many }) => ({
  group: one(chatGroups, {
    fields: [chats.groupId],
    references: [chatGroups.id]
  }),
  assignedAgent: one(users, {
    fields: [chats.assignedAgentId],
    references: [users.id]
  }),
  messages: many(chatMessages),
  files: many(chatFiles)
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  chat: one(chats, {
    fields: [chatMessages.chatId],
    references: [chats.id]
  })
}));

export const chatFilesRelations = relations(chatFiles, ({ one }) => ({
  chat: one(chats, {
    fields: [chatFiles.chatId],
    references: [chats.id]
  }),
  message: one(chatMessages, {
    fields: [chatFiles.messageId],
    references: [chatMessages.id]
  })
}));

export const cannedMessagesRelations = relations(cannedMessages, ({ one }) => ({
  group: one(chatGroups, {
    fields: [cannedMessages.groupId],
    references: [chatGroups.id]
  })
}));

export const chatAgentsRelations = relations(chatAgents, ({ one }) => ({
  agent: one(users, {
    fields: [chatAgents.agentId],
    references: [users.id]
  }),
  group: one(chatGroups, {
    fields: [chatAgents.groupId],
    references: [chatGroups.id]
  })
}));

export const itsmTicketsRelations = relations(itsmTickets, ({ one }) => ({
  chat: one(chats, {
    fields: [itsmTickets.chatId],
    references: [chats.id]
  })
}));

// Insert schemas
export const insertChatGroupSchema = createInsertSchema(chatGroups).omit({ id: true, createdAt: true, updatedAt: true });
export const insertChatSchema = createInsertSchema(chats).omit({ id: true, createdAt: true, updatedAt: true, lastMessageAt: true });
export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({ id: true, createdAt: true });
export const insertChatFileSchema = createInsertSchema(chatFiles).omit({ id: true, createdAt: true });
export const insertCannedMessageSchema = createInsertSchema(cannedMessages).omit({ id: true, createdAt: true, updatedAt: true });
export const insertChatAgentSchema = createInsertSchema(chatAgents).omit({ id: true, createdAt: true });
export const insertItsmTicketSchema = createInsertSchema(itsmTickets).omit({ id: true, createdAt: true, updatedAt: true });

// Types
export type ChatGroup = typeof chatGroups.$inferSelect;
export type Chat = typeof chats.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type ChatFile = typeof chatFiles.$inferSelect;
export type CannedMessage = typeof cannedMessages.$inferSelect;
export type ChatAgent = typeof chatAgents.$inferSelect;
export type ItsmTicket = typeof itsmTickets.$inferSelect;

export type InsertChatGroup = z.infer<typeof insertChatGroupSchema>;
export type InsertChat = z.infer<typeof insertChatSchema>;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type InsertChatFile = z.infer<typeof insertChatFileSchema>;
export type InsertCannedMessage = z.infer<typeof insertCannedMessageSchema>;
export type InsertChatAgent = z.infer<typeof insertChatAgentSchema>;
export type InsertItsmTicket = z.infer<typeof insertItsmTicketSchema>;
