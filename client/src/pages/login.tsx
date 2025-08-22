import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { useMutation } from '@tanstack/react-query';

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { toast } = useToast();

  // Handle URL parameters (from SAML redirect)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = urlParams.get('token');
    const error = urlParams.get('error');
    
    // Handle authentication errors
    if (error) {
      const errorMessages: Record<string, string> = {
        'saml_failed': 'SAML authentication failed. Please try again.',
        'saml_error': 'An error occurred during SAML authentication.',
        'token_failed': 'Failed to generate authentication token.',
      };
      
      toast({
        title: 'Authentication Error',
        description: errorMessages[error] || 'An authentication error occurred.',
        variant: 'destructive'
      });
      
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }
    
    // If token from SAML, store it and redirect
    if (tokenFromUrl) {
      localStorage.setItem('agent_token', tokenFromUrl);
      
      // Verify token and redirect
      fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${tokenFromUrl}`
        }
      })
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          localStorage.setItem('agent_user', JSON.stringify(data.user));
          window.dispatchEvent(new Event('authStateChange'));
          
          const redirectPath = data.user.role === 'admin' ? '/admin' : '/agent';
          window.location.href = redirectPath;
        }
      })
      .catch(() => {
        localStorage.removeItem('agent_token');
        toast({
          title: 'Authentication Error',
          description: 'Invalid authentication token.',
          variant: 'destructive'
        });
      });
      return;
    }
  }, [toast]);

  const loginMutation = useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(credentials),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Login failed');
      }
      
      return response.json();
    },
    onSuccess: (data: any) => {
      // Store auth token
      if (data && data.token && data.user) {
        localStorage.setItem('agent_token', data.token);
        localStorage.setItem('agent_user', JSON.stringify(data.user));
        
        // Trigger auth state change event
        window.dispatchEvent(new Event('authStateChange'));
        
        toast({
          title: 'Login Successful',
          description: `Welcome back, ${data.user.name || 'Agent'}!`
        });
        
        console.log('Redirecting to /agent...');
        
        // Force navigation - go to admin if admin, otherwise agent portal
        if (data.user.role === 'admin') {
          window.location.href = '/admin';
        } else {
          window.location.href = '/agent';
        }
      } else {
        console.error('Invalid login response:', data);
        toast({
          title: 'Login Error',
          description: 'Invalid response from server',
          variant: 'destructive'
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: 'Login Failed',
        description: error.message || 'Invalid credentials',
        variant: 'destructive'
      });
    }
  });

  const samlLoginMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/auth/saml/login');
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.message || 'SAML login failed');
      }
      return response.json();
    },
    onSuccess: (data: any) => {
      // If we get a response, it means SAML is not configured
      if (data && data.required) {
        toast({
          title: 'SAML Not Configured',
          description: 'Please add SAML environment variables to enable Microsoft login',
          variant: 'destructive'
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: 'SAML Login Failed',
        description: error.message || 'Failed to initiate SAML login',
        variant: 'destructive'
      });
    }
  });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast({
        title: 'Missing Information',
        description: 'Please enter both email and password',
        variant: 'destructive'
      });
      return;
    }
    loginMutation.mutate({ email, password });
  };

  const handleSamlLogin = () => {
    // Directly redirect to SAML endpoint - it will handle the redirect to Microsoft
    window.location.href = '/api/auth/saml/login';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-blue-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white rounded-full mb-4">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">AV</span>
            </div>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">AugVue Agent Portal</h1>
          <p className="text-blue-200">A Hexaware Product</p>
        </div>

        <Card className="shadow-2xl border-0">
          <CardHeader className="space-y-1 pb-6">
            <CardTitle className="text-2xl font-bold text-center text-gray-900">
              Agent Login
            </CardTitle>
            <p className="text-center text-gray-600">
              Sign in to access the agent dashboard
            </p>
          </CardHeader>
          
          <CardContent className="space-y-6">
            {/* SAML Login Button */}
            <Button
              onClick={handleSamlLogin}
              disabled={samlLoginMutation.isPending}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 text-lg font-medium"
              data-testid="button-saml-login"
            >
              {samlLoginMutation.isPending ? (
                <div className="flex items-center justify-center">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                  Redirecting...
                </div>
              ) : (
                <div className="flex items-center justify-center">
                  <i className="fab fa-microsoft mr-2"></i>
                  Sign in with Microsoft
                </div>
              )}
            </Button>

            {/* Divider */}
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-gray-300" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">Or continue with email</span>
              </div>
            </div>

            {/* Email/Password Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="agent@hexaware.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="py-3"
                  data-testid="input-email"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="py-3"
                  data-testid="input-password"
                />
              </div>

              <Button
                type="submit"
                disabled={loginMutation.isPending}
                className="w-full bg-gray-900 hover:bg-gray-800 text-white py-3 text-lg font-medium"
                data-testid="button-login"
              >
                {loginMutation.isPending ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                    Signing in...
                  </div>
                ) : (
                  'Sign In'
                )}
              </Button>
            </form>

            {/* Footer */}
            <div className="text-center text-sm text-gray-500 pt-4 border-t">
              <p>Need access? Contact your system administrator</p>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center mt-8 text-blue-200 text-sm">
          <p>© 2025 Hexaware Technologies. All rights reserved.</p>
        </div>
      </div>
    </div>
  );
}