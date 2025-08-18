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
