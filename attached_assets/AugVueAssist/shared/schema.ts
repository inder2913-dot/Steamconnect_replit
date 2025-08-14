import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const sessions = pgTable("sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  pin: varchar("pin", { length: 6 }).notNull().unique(),
  adminId: varchar("admin_id").references(() => users.id),
  userId: varchar("user_id"),
  status: varchar("status").notNull().default("waiting"), // waiting, active, completed, expired
  sessionType: text("session_type").notNull(),
  estimatedDuration: text("estimated_duration").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  expiresAt: timestamp("expires_at").notNull(),
  connectedAt: timestamp("connected_at"),
  endedAt: timestamp("ended_at"),
  isScreenFrozen: boolean("is_screen_frozen").notNull().default(false),
  notes: text("notes"),
});

export const annotations = pgTable("annotations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => sessions.id),
  type: varchar("type").notNull(), // pen, highlighter, arrow, circle, clear
  data: text("data").notNull(), // JSON string containing drawing data
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertSessionSchema = createInsertSchema(sessions).pick({
  sessionType: true,
  estimatedDuration: true,
}).extend({
  pin: z.string().length(6).optional(),
});

export const insertAnnotationSchema = createInsertSchema(annotations).pick({
  sessionId: true,
  type: true,
  data: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Session = typeof sessions.$inferSelect;
export type InsertAnnotation = z.infer<typeof insertAnnotationSchema>;
export type Annotation = typeof annotations.$inferSelect;
