import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

const router = express.Router();

// Mock user database (replace with real database)
const users = [
  {
    id: '1',
    email: 'admin@hexaware.com',
    name: 'Admin User',
    password: '$2a$10$rOjLHjfNlJZx4y5qGN8bH.WfOqXQx1QKl6R6jM8j7G5L8wKj9D7Km', // password: admin123
    role: 'admin'
  },
  {
    id: '2',
    email: 'agent@hexaware.com',
    name: 'Support Agent',
    password: '$2a$10$rOjLHjfNlJZx4y5qGN8bH.WfOqXQx1QKl6R6jM8j7G5L8wKj9D7Km', // password: admin123
    role: 'agent'
  }
];

const JWT_SECRET = process.env.JWT_SECRET || 'augvue-secret-key-change-in-production';

// Login schema validation
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

// Standard email/password login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    
    // Find user
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    
    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    
    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: user.id, 
        email: user.email, 
        name: user.name,
        role: user.role 
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });
    
  } catch (error) {
    console.error('Login error:', error);
    res.status(400).json({ message: 'Invalid request data' });
  }
});

// SAML login initiation
router.get('/saml/login', (req, res) => {
  // This would typically redirect to your SAML provider
  // For now, return the configuration needed
  res.json({
    redirectUrl: process.env.SAML_LOGIN_URL || 'https://login.microsoftonline.com/YOUR_TENANT_ID/saml2',
    message: 'SAML configuration required'
  });
});

// SAML callback endpoint
router.post('/saml/callback', (req, res) => {
  try {
    // This is where you would process the SAML response
    // For now, we'll simulate a successful SAML login
    
    // Extract user info from SAML response (this would be done by a SAML library)
    const samlUser = {
      email: req.body.email || 'saml.user@hexaware.com',
      name: req.body.name || 'SAML User',
      id: req.body.id || 'saml-user-id'
    };
    
    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: samlUser.id, 
        email: samlUser.email, 
        name: samlUser.name,
        role: 'agent',
        authMethod: 'saml'
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    
    // Redirect to agent portal with token
    res.redirect(`/agent?token=${token}`);
    
  } catch (error) {
    console.error('SAML callback error:', error);
    res.status(500).json({ message: 'SAML authentication failed' });
  }
});

// Logout
router.post('/logout', (req, res) => {
  // For JWT, logout is handled client-side by removing the token
  res.json({ message: 'Logged out successfully' });
});

// Verify token middleware
export const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }
  
  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ message: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// Get current user
router.get('/me', authenticateToken, (req: any, res) => {
  res.json({ user: req.user });
});

export default router;