import { type User, type InsertUser, type Session, type InsertSession, type Annotation, type InsertAnnotation } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Session methods
  createSession(session: InsertSession): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  getSessionByPin(pin: string): Promise<Session | undefined>;
  updateSession(id: string, updates: Partial<Session>): Promise<Session | undefined>;
  getActiveSessions(): Promise<Session[]>;
  getExpiredSessions(): Promise<Session[]>;
  deleteSession(id: string): Promise<void>;

  // Annotation methods
  createAnnotation(annotation: InsertAnnotation): Promise<Annotation>;
  getAnnotationsBySession(sessionId: string): Promise<Annotation[]>;
  deleteAnnotationsBySession(sessionId: string): Promise<void>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private sessions: Map<string, Session>;
  private annotations: Map<string, Annotation>;

  constructor() {
    this.users = new Map();
    this.sessions = new Map();
    this.annotations = new Map();
  }

  // User methods
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  // Session methods
  async createSession(insertSession: InsertSession): Promise<Session> {
    const id = randomUUID();
    const pin = insertSession.pin || Math.floor(100000 + Math.random() * 900000).toString();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + 10 * 60 * 1000); // 10 minutes

    const session: Session = {
      id,
      pin,
      adminId: null,
      userId: null,
      status: "waiting",
      sessionType: insertSession.sessionType,
      estimatedDuration: insertSession.estimatedDuration,
      createdAt,
      expiresAt,
      connectedAt: null,
      endedAt: null,
      isScreenFrozen: false,
      notes: null,
    };

    this.sessions.set(id, session);
    return session;
  }

  async getSession(id: string): Promise<Session | undefined> {
    return this.sessions.get(id);
  }

  async getSessionByPin(pin: string): Promise<Session | undefined> {
    return Array.from(this.sessions.values()).find(
      (session) => session.pin === pin && session.status !== "expired"
    );
  }

  async updateSession(id: string, updates: Partial<Session>): Promise<Session | undefined> {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    const updatedSession = { ...session, ...updates };
    this.sessions.set(id, updatedSession);
    return updatedSession;
  }

  async getActiveSessions(): Promise<Session[]> {
    return Array.from(this.sessions.values()).filter(
      (session) => session.status === "active"
    );
  }

  async getExpiredSessions(): Promise<Session[]> {
    const now = new Date();
    return Array.from(this.sessions.values()).filter(
      (session) => session.expiresAt < now || session.status === "expired"
    );
  }

  async deleteSession(id: string): Promise<void> {
    this.sessions.delete(id);
    // Also delete related annotations
    const annotationsToDelete = Array.from(this.annotations.values())
      .filter(annotation => annotation.sessionId === id);
    
    annotationsToDelete.forEach(annotation => {
      this.annotations.delete(annotation.id);
    });
  }

  // Annotation methods
  async createAnnotation(insertAnnotation: InsertAnnotation): Promise<Annotation> {
    const id = randomUUID();
    const annotation: Annotation = {
      id,
      ...insertAnnotation,
      createdAt: new Date(),
    };

    this.annotations.set(id, annotation);
    return annotation;
  }

  async getAnnotationsBySession(sessionId: string): Promise<Annotation[]> {
    return Array.from(this.annotations.values())
      .filter(annotation => annotation.sessionId === sessionId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async deleteAnnotationsBySession(sessionId: string): Promise<void> {
    const annotationsToDelete = Array.from(this.annotations.values())
      .filter(annotation => annotation.sessionId === sessionId);
    
    annotationsToDelete.forEach(annotation => {
      this.annotations.delete(annotation.id);
    });
  }
}

export const storage = new MemStorage();
