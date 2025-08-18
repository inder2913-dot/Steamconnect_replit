import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';

interface AuthGuardProps {
  children: React.ReactNode;
  requireAuth?: boolean;
}

export function AuthGuard({ children, requireAuth = true }: AuthGuardProps) {
  const [, setLocation] = useLocation();
  const [isChecking, setIsChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('agent_token');
      const user = localStorage.getItem('agent_user');
      
      if (token && user) {
        try {
          const userData = JSON.parse(user);
          // Additional validation could be added here
          setIsAuthenticated(true);
        } catch (error) {
          // Invalid user data, clear storage
          localStorage.removeItem('agent_token');
          localStorage.removeItem('agent_user');
          setIsAuthenticated(false);
        }
      } else {
        setIsAuthenticated(false);
      }
      
      setIsChecking(false);
    };

    checkAuth();
  }, []);

  useEffect(() => {
    if (!isChecking) {
      if (requireAuth && !isAuthenticated) {
        setLocation('/login');
      } else if (!requireAuth && isAuthenticated) {
        setLocation('/agent');
      }
    }
  }, [isChecking, isAuthenticated, requireAuth, setLocation]);

  if (isChecking) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-blue-900 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white rounded-full mb-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
          <p className="text-white text-lg">Checking authentication...</p>
        </div>
      </div>
    );
  }

  if (requireAuth && !isAuthenticated) {
    return null; // Will redirect to login
  }

  if (!requireAuth && isAuthenticated) {
    return null; // Will redirect to agent portal
  }

  return <>{children}</>;
}

export function useAuth() {
  const [user, setUser] = useState<any>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('agent_token');
    const userData = localStorage.getItem('agent_user');
    
    if (token && userData) {
      try {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        setIsAuthenticated(true);
        console.log('Auth state loaded from localStorage:', parsedUser);
      } catch (error) {
        logout();
      }
    }
  }, []);

  // Listen for storage changes (when login happens)
  useEffect(() => {
    const handleStorageChange = () => {
      const token = localStorage.getItem('agent_token');
      const userData = localStorage.getItem('agent_user');
      
      if (token && userData) {
        try {
          const parsedUser = JSON.parse(userData);
          setUser(parsedUser);
          setIsAuthenticated(true);
          console.log('Auth state updated from storage change:', parsedUser);
        } catch (error) {
          console.error('Failed to parse user data:', error);
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
    };

    // Listen for manual state changes
    window.addEventListener('storage', handleStorageChange);
    
    // Also listen for a custom event for same-window changes
    window.addEventListener('authStateChange', handleStorageChange);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('authStateChange', handleStorageChange);
    };
  }, []);

  const logout = () => {
    localStorage.removeItem('agent_token');
    localStorage.removeItem('agent_user');
    setUser(null);
    setIsAuthenticated(false);
    window.location.href = '/login';
  };

  return {
    user,
    isAuthenticated,
    logout
  };
}