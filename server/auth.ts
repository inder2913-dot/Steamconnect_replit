import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import passport from 'passport';
import { Strategy as SamlStrategy } from 'passport-saml';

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

// SAML Configuration
console.log('🔐 Initializing SAML configuration...');
console.log('🔐 SAML_CERT exists:', !!process.env.SAML_CERT);
console.log('🔐 SAML_LOGIN_URL:', process.env.SAML_LOGIN_URL?.substring(0, 50) + '...');
console.log('🔐 SAML_ISSUER env var:', process.env.SAML_ISSUER);
console.log('🔐 SAML_CALLBACK_URL env var:', process.env.SAML_CALLBACK_URL);

const samlConfig = {
  entryPoint: process.env.SAML_LOGIN_URL || 'https://login.microsoftonline.com/02390b54-1d42-40cb-949f-4ba1fdaa5c8d/saml2',
  issuer: process.env.SAML_CALLBACK_URL || 'https://stream-connect-inder2913.replit.app/api/auth/saml/callback', // Force use callback URL as issuer to match Azure config
  cert: process.env.SAML_CERT,
  callbackUrl: process.env.SAML_CALLBACK_URL || 'https://stream-connect-inder2913.replit.app/api/auth/saml/callback',
  validateInResponseTo: false,
  disableRequestedAuthnContext: true,
  // Try alternative SAML binding that uses GET instead of POST to avoid Replit security restrictions
  protocol: 'http://schemas.xmlsoap.org/soap/envelope/',
  authnRequestBinding: 'HTTP-Redirect',
  forceAuthn: false,
  skipRequestCompression: false,
  acceptedClockSkewMs: 5000
};

console.log('🔐 Final SAML Config:');
console.log('🔐 entryPoint:', samlConfig.entryPoint);
console.log('🔐 issuer:', samlConfig.issuer);
console.log('🔐 callbackUrl:', samlConfig.callbackUrl);

// Initialize Passport SAML Strategy - only if certificate is available
console.log('🔐 Checking SAML certificate...');
console.log('🔐 Certificate length:', samlConfig.cert?.length);
console.log('🔐 Certificate starts with BEGIN:', samlConfig.cert?.startsWith('-----BEGIN'));

if (samlConfig.cert && samlConfig.cert.includes('BEGIN CERTIFICATE')) {
  console.log('🔐 SAML certificate valid, initializing strategy...');
  
  const completeSamlConfig = {
    ...samlConfig,
    cert: samlConfig.cert as string // Type assertion since we checked it exists
  };
  
  try {
    passport.use(new SamlStrategy(completeSamlConfig, (profile: any, done: any) => {
      console.log('🔐 SAML Profile received:', profile);
      
      // Extract user information from SAML profile
      const user = {
        id: profile.id || profile.nameID || profile.email,
        email: profile.email || profile.nameID,
        name: profile.name || profile.displayName || 'SAML User',
        role: 'agent', // Default role for SAML users
        authMethod: 'saml'
      };
      
      console.log('🔐 SAML User created:', user);
      return done(null, user);
    }));
    
    console.log('✅ SAML Strategy initialized successfully');
  } catch (error) {
    console.error('❌ SAML Strategy initialization failed:', error);
  }
} else {
  console.log('❌ SAML Strategy not initialized - certificate not configured properly');
  console.log('❌ Certificate exists:', !!samlConfig.cert);
  console.log('❌ Has BEGIN marker:', samlConfig.cert?.includes('BEGIN CERTIFICATE'));
}

// Passport serialization
passport.serializeUser((user: any, done) => {
  done(null, user);
});

passport.deserializeUser((user: any, done) => {
  done(null, user);
});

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

// Microsoft OAuth 2.0 Authentication (Alternative to SAML)
// This works better with Replit's security restrictions
router.get('/microsoft/login', (req, res) => {
  console.log('🔐 Microsoft OAuth Login attempt');
  
  const tenantId = '02390b54-1d42-40cb-949f-4ba1fdaa5c8d'; // Your tenant ID
  const clientId = process.env.MICROSOFT_CLIENT_ID || 'your-client-id';
  // Force production domain for OAuth redirect
  const redirectUri = encodeURIComponent('https://stream-connect-inder2913.replit.app/api/auth/microsoft/callback');
  const scope = encodeURIComponent('openid profile email');
  
  const authUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize?` +
    `client_id=${clientId}&` +
    `response_type=code&` +
    `redirect_uri=${redirectUri}&` +
    `scope=${scope}&` +
    `response_mode=query`;
  
  console.log('🔐 Redirecting to Microsoft OAuth:', authUrl);
  res.redirect(authUrl);
});

// Microsoft OAuth callback handler
router.get('/microsoft/callback', async (req, res) => {
  console.log('🔐 Microsoft OAuth callback received');
  console.log('🔐 Full URL:', req.url);
  console.log('🔐 Query params:', req.query);
  console.log('🔐 Headers:', req.headers);
  
  const { code, error, error_description } = req.query;
  
  if (error) {
    console.error('OAuth Error:', error, error_description);
    return res.redirect('/login?error=oauth_failed');
  }
  
  if (!code) {
    console.error('No authorization code received');
    return res.redirect('/login?error=no_code');
  }
  
  try {
    // Exchange code for token
    const tenantId = '02390b54-1d42-40cb-949f-4ba1fdaa5c8d';
    const clientId = process.env.MICROSOFT_CLIENT_ID || 'your-client-id';
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET || 'your-client-secret';
    // Force production domain for OAuth callback
    const redirectUri = 'https://stream-connect-inder2913.replit.app/api/auth/microsoft/callback';
    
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
    
    const tokenData = await tokenResponse.json();
    
    if (tokenData.error) {
      console.error('Token exchange error:', tokenData);
      return res.redirect('/login?error=token_failed');
    }
    
    // Decode user info from ID token
    const idToken = tokenData.id_token;
    const tokenParts = idToken.split('.');
    const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64').toString());
    
    console.log('🔐 OAuth User info:', {
      email: payload.email,
      name: payload.name,
      upn: payload.upn
    });
    
    // Create user object
    const user = {
      id: payload.oid || payload.sub,
      email: payload.email || payload.upn,
      name: payload.name || 'Microsoft User',
      role: 'agent',
      authMethod: 'oauth'
    };
    
    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: user.id, 
        email: user.email, 
        name: user.name,
        role: user.role,
        authMethod: 'oauth'
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    
    console.log('🔐 OAuth Authentication Successful:', user.email);
    
    // Redirect to agent portal
    res.redirect(`/agent?token=${token}`);
    
  } catch (error) {
    console.error('🔐 OAuth callback error:', error);
    console.error('🔐 Error details:', error instanceof Error ? error.message : 'Unknown error');
    console.error('🔐 Stack trace:', error instanceof Error ? error.stack : 'No stack');
    res.redirect('/login?error=oauth_callback_failed');
  }
});

// Test route to verify callback routing works
router.get('/microsoft/test', (req, res) => {
  console.log('🔐 Microsoft test route accessed');
  res.json({ 
    message: 'Microsoft auth routes working', 
    timestamp: new Date().toISOString(),
    query: req.query,
    headers: req.headers,
    url: req.url
  });
});

// Add catch-all route for debugging Microsoft routes
router.all('/microsoft/*', (req, res) => {
  console.log('🚨 UNHANDLED Microsoft route:', req.method, req.path);
  console.log('🚨 Query params:', req.query);
  console.log('🚨 Body:', req.body);
  res.status(404).json({
    error: 'Microsoft route not found',
    method: req.method,
    path: req.path,
    available_routes: ['/microsoft/login', '/microsoft/callback', '/microsoft/test']
  });
});

// SAML login initiation (keeping as fallback)
router.get('/saml/login', (req, res, next) => {
  console.log('🔐 SAML Login attempt - cert exists:', !!samlConfig.cert, 'length:', samlConfig.cert?.length);
  console.log('🔐 SAML Config being used:');
  console.log('🔐   entryPoint:', samlConfig.entryPoint);
  console.log('🔐   issuer:', samlConfig.issuer);
  console.log('🔐   callbackUrl:', samlConfig.callbackUrl);
  
  // Instead of trying SAML, redirect to OAuth which works better on Replit
  return res.json({
    message: 'SAML authentication has compatibility issues with Replit security. Please use OAuth instead.',
    recommendedAuth: `/api/auth/microsoft/login`,
    issue: 'Replit security middleware blocks external SAML POST requests',
    solution: 'Use Microsoft OAuth 2.0 which uses GET redirects instead'
  });
  
  // Original SAML code commented out due to Replit security restrictions
  /*
  if (!samlConfig.cert || !samlConfig.cert.includes('BEGIN CERTIFICATE')) {
    console.log('SAML not properly configured');
    return res.status(500).json({ 
      message: 'SAML not configured. Please add SAML environment variables.',
      required: ['SAML_LOGIN_URL', 'SAML_ISSUER', 'SAML_CERT', 'SAML_CALLBACK_URL'],
      redirectUrl: samlConfig.entryPoint
    });
  }
  
  console.log('🔐 Initiating SAML authentication with passport');
  passport.authenticate('saml', { 
    failureRedirect: '/login?error=saml_failed',
    failureMessage: true 
  })(req, res, next);
  */
});

// SAML callback endpoint (GET) - for initial redirects
router.get('/saml/callback', (req, res) => {
  console.log('🔐 SAML GET callback accessed - redirecting to login');
  console.log('🔐 Query params:', req.query);
  
  // If this is a GET request to the callback, it's likely Azure redirecting
  // Let's redirect to the login page to restart the SAML flow
  res.redirect('/login?info=saml_redirect');
});

// SAML callback endpoint (POST) - for actual SAML response
router.post('/saml/callback', (req, res, next) => {
  console.log('🔐 SAML POST callback received');
  console.log('🔐 Request body keys:', Object.keys(req.body));
  console.log('🔐 Request headers:', {
    'content-type': req.headers['content-type'],
    'user-agent': req.headers['user-agent']
  });
  
  // Handle Azure SAML responses that don't include X-Requested-With header
  // This is normal for SAML flows - Azure sends standard form POST
  if (!req.headers['x-requested-with']) {
    console.log('🔐 Adding X-Requested-With header for SAML compatibility');
    req.headers['x-requested-with'] = 'XMLHttpRequest';
  }
  
  if (!samlConfig.cert) {
    return res.status(500).json({ message: 'SAML not configured' });
  }

  passport.authenticate('saml', (err: any, user: any, info: any) => {
    if (err) {
      console.error('SAML Authentication Error:', err);
      return res.redirect('/login?error=saml_error');
    }
    
    if (!user) {
      console.error('SAML Authentication Failed:', info);
      return res.redirect('/login?error=saml_failed');
    }
    
    try {
      // Generate JWT token for the authenticated user
      const token = jwt.sign(
        { 
          userId: user.id, 
          email: user.email, 
          name: user.name,
          role: user.role || 'agent',
          authMethod: 'saml'
        },
        JWT_SECRET,
        { expiresIn: '24h' }
      );
      
      console.log('SAML Authentication Successful:', user.email);
      
      // Redirect based on user role
      const redirectUrl = user.role === 'admin' ? '/admin' : '/agent';
      res.redirect(`${redirectUrl}?token=${token}`);
      
    } catch (error) {
      console.error('JWT Token Generation Error:', error);
      res.redirect('/login?error=token_failed');
    }
  })(req, res, next);
});

// SAML metadata endpoint (for Azure configuration)
router.get('/saml/metadata', (req, res) => {
  if (!samlConfig.cert) {
    return res.status(500).json({ message: 'SAML not configured' });
  }
  
  const metadata = `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${samlConfig.callbackUrl}">
  <md:SPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <md:AssertionConsumerService index="0" isDefault="true" Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${samlConfig.callbackUrl}" />
  </md:SPSSODescriptor>
</md:EntityDescriptor>`;
  
  res.set('Content-Type', 'application/xml');
  res.send(metadata);
});

// Configuration helper endpoint
router.get('/saml/config', (req, res) => {
  res.json({
    entityId: samlConfig.issuer,
    callbackUrl: samlConfig.callbackUrl,
    entryPoint: samlConfig.entryPoint,
    certificateConfigured: !!samlConfig.cert,
    azureConfiguration: {
      identifier: samlConfig.issuer,
      replyUrl: samlConfig.callbackUrl,
      signOnUrl: `${req.protocol}://${req.get('host')}/login`
    },
    troubleshooting: {
      currentIssuer: samlConfig.issuer,
      expectedByAzure: "Should match Azure Enterprise App 'Identifier (Entity ID)'",
      instructions: "Make sure Azure Identifier exactly matches: " + samlConfig.issuer
    }
  });
});

// Test endpoint to manually check SAML configuration
router.get('/saml/test', (req, res) => {
  try {
    res.json({ 
      status: 'SAML Configuration Test',
      config: {
        issuer: samlConfig.issuer,
        callbackUrl: samlConfig.callbackUrl,
        entryPoint: samlConfig.entryPoint,
        certificateLength: samlConfig.cert?.length || 0
      },
      azureRequirements: {
        identifier: samlConfig.issuer,
        replyUrl: samlConfig.callbackUrl,
        note: "Azure Enterprise App Identifier must EXACTLY match the issuer above"
      }
    });
  } catch (error: any) {
    res.json({ 
      error: 'Configuration test failed',
      message: error?.message || 'Unknown error',
      config: {
        issuer: samlConfig.issuer,
        callbackUrl: samlConfig.callbackUrl
      }
    });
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