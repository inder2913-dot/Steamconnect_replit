import { sql } from "drizzle-orm";
import { pgTable, text, varchar } from "drizzle-orm/pg-core";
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
  type: z.enum(['pen', 'highlighter', 'text', 'circle', 'square', 'arrow', 'clear', 'freeze', 'unfreeze']),
  // Normalized coordinates (0-1 range) for cross-device compatibility
  points: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
  center: z.object({ x: z.number(), y: z.number() }).optional(),
  startPoint: z.object({ x: z.number(), y: z.number() }).optional(),
  endPoint: z.object({ x: z.number(), y: z.number() }).optional(),
  radius: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  color: z.string().default('#ff0000'),
  size: z.number().default(3),
  text: z.string().optional(),
  sessionId: z.string(),
  timestamp: z.number().default(() => Date.now())
});

export type Annotation = z.infer<typeof annotationSchema>;
