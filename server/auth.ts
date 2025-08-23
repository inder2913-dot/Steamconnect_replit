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

// Microsoft OAuth 2.0 Authentication
router.get('/microsoft/login', (req, res) => {
  console.log('🔐 Microsoft OAuth Login initiated');
  
  const tenantId = process.env.MICROSOFT_TENANT_ID;
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  
  // Debug: Log the actual values being used
  console.log('🔐 DEBUG - Environment Values:');
  console.log('🔐 TENANT_ID:', tenantId);
  console.log('🔐 CLIENT_ID:', clientId);
  console.log('🔐 Current CLIENT_ID is correct:', clientId);
  
  if (!tenantId || !clientId) {
    console.error('🔐 Missing Microsoft OAuth configuration');
    return res.redirect('/login?error=oauth_not_configured');
  }
  
  // Use dynamic redirect URI based on current request
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const redirectUri = encodeURIComponent(`${protocol}://${host}/api/auth/microsoft/callback`);
  
  console.log('🔐 Dynamic redirect URI:', `${protocol}://${host}/api/auth/microsoft/callback`);
  const scope = encodeURIComponent('openid profile email');
  
  const authUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize?` +
    `client_id=${clientId}&` +
    `response_type=code&` +
    `redirect_uri=${redirectUri}&` +
    `scope=${scope}&` +
    `response_mode=query&` +
    `state=${Date.now()}`; // Add state for security
  
  console.log('🔐 Redirecting to Microsoft OAuth');
  res.redirect(authUrl);
});

// Microsoft OAuth callback handler
router.get('/microsoft/callback', async (req, res) => {
  console.log('🔐 Microsoft OAuth callback received');
  console.log('🔐 Query params:', req.query);
  console.log('🔐 Full URL:', req.url);
  console.log('🔐 Environment check:', {
    hasTenantId: !!process.env.MICROSOFT_TENANT_ID,
    hasClientId: !!process.env.MICROSOFT_CLIENT_ID,
    hasClientSecret: !!process.env.MICROSOFT_CLIENT_SECRET
  });
  
  const { code, error, error_description } = req.query;
  
  if (error) {
    console.error('🔐 OAuth Error:', error, error_description);
    return res.redirect('/login?error=oauth_failed');
  }
  
  if (!code) {
    console.error('🔐 No authorization code received');
    return res.redirect('/login?error=no_code');
  }
  
  try {
    // Exchange code for token
    const tenantId = process.env.MICROSOFT_TENANT_ID;
    const clientId = process.env.MICROSOFT_CLIENT_ID;
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
    // Use dynamic redirect URI based on current request
    const protocol = req.headers['x-forwarded-proto'] || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const redirectUri = `${protocol}://${host}/api/auth/microsoft/callback`;
    
    if (!tenantId || !clientId || !clientSecret) {
      console.error('🔐 Missing Microsoft OAuth configuration for token exchange');
      return res.redirect('/login?error=oauth_not_configured');
    }
    
    console.log('🔐 Exchanging authorization code for token...');
    
    const tokenResponse = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: code as string,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        scope: 'openid profile email'
      })
    });
    
    console.log('🔐 Token response status:', tokenResponse.status, tokenResponse.statusText);
    
    const tokenData = await tokenResponse.json();
    console.log('🔐 Token response data keys:', Object.keys(tokenData));
    
    if (tokenData.error) {
      console.error('🔐 Token exchange error:', tokenData);
      return res.redirect('/login?error=token_failed');
    }
    
    // Decode user info from ID token
    const idToken = tokenData.id_token;
    const tokenParts = idToken.split('.');
    const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64').toString());
    
    console.log('🔐 Microsoft token payload:', payload);
    
    // Create user object with better email handling
    const user = {
      id: payload.oid || payload.sub || 'unknown',
      email: payload.email || payload.preferred_username || payload.upn || 'unknown@example.com',
      name: payload.name || payload.given_name || 'Microsoft User',
      role: 'agent', // Default role, you can customize this logic
      authMethod: 'microsoft'
    };
    
    console.log('🔐 Microsoft user authenticated:', user.email);
    
    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: user.id, 
        email: user.email, 
        name: user.name,
        role: user.role,
        authMethod: 'microsoft'
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    
    console.log('🔐 Microsoft OAuth Authentication Successful:', user.email);
    
    // Redirect to appropriate portal
    const redirectPath = user.role === 'admin' ? '/admin' : '/agent';
    res.redirect(`${redirectPath}?token=${token}`);
    
  } catch (error) {
    console.error('🔐 OAuth callback error:', error);
    console.error('🔐 Error details:', error instanceof Error ? error.message : 'Unknown error');
    console.error('🔐 Stack trace:', error instanceof Error ? error.stack : 'No stack trace');
    res.redirect('/login?error=oauth_callback_failed');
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