import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useWebRTC } from '@/hooks/use-webrtc.ts';
import { AnnotationCanvas, AnnotationData } from '@/components/annotation-canvas';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { useAuth } from '@/components/auth-guard';
import { io, Socket } from 'socket.io-client';
import { Maximize, Minimize, LogOut } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function AdminPortal() {
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [isVideoSessionActive, setIsVideoSessionActive] = useState(false);
  const [sessionTimer, setSessionTimer] = useState('00:00');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [sessionState, setSessionState] = useState<'lobby' | 'waiting' | 'active'>('lobby');
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  // Shared annotation state between tools panel and drawing canvas
  const [currentTool, setCurrentTool] = useState<'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text' | 'move' | 'numbered-arrow'>('pen');
  const [currentColor, setCurrentColor] = useState('#EF4444');
  const [brushSize, setBrushSize] = useState(3);
  const [isFrozen, setIsFrozen] = useState(false);
  const [isAgentMicMuted, setIsAgentMicMuted] = useState(true); // Agent's own mic starts muted
  
  const { toast } = useToast();
  const { user, logout } = useAuth();

  // Handle SAML token from URL
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = urlParams.get('token');
    
    if (tokenFromUrl) {
      localStorage.setItem('agent_token', tokenFromUrl);
      
      // Verify token and store user data
      fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${tokenFromUrl}`
        }
      })
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          localStorage.setItem('agent_user', JSON.stringify(data.user));
          toast({
            title: 'SAML Authentication Successful',
            description: `Welcome back, ${data.user.name}!`
          });
          // Clean up URL
          window.history.replaceState({}, document.title, window.location.pathname);
          // Force reload to update auth state
          window.location.reload();
        }
      })
      .catch(error => {
        console.error('Token verification failed:', error);
        toast({
          title: 'Authentication Error',
          description: 'Failed to verify SAML token.',
          variant: 'destructive'
        });
      });
    }
  }, [toast]);

  // WebRTC connection using our working hook
  const { localStream, remoteStream, createOffer, createAnswer, setRemoteDescription, addIceCandidate, cleanup } = useWebRTC();
  
  // Video element reference for coordinate transformations
  const videoRef = useRef<HTMLVideoElement>(null);

  // Initialize socket connection
  useEffect(() => {
    const socketConnection = io();
    
    socketConnection.on('connect', () => {
      console.log('Agent connected to server');
      setIsConnected(true);
    });

    socketConnection.on('disconnect', () => {
      console.log('Agent disconnected from server');
      setIsConnected(false);
    });

    // Handle user joining session - trigger WebRTC connection
    socketConnection.on('join-session', async (data) => {
      if (data.role === 'guest' && currentSession?.pin) {
        console.log('Agent: User joined session, starting WebRTC...');
        setSessionState('active');
        setIsVideoSessionActive(true);
        
        // Start agent's own audio stream for communication
        try {
          console.log('Agent: Requesting microphone access...');
          const agentStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false
          });
          
          // Mute by default
          const audioTrack = agentStream.getAudioTracks()[0];
          if (audioTrack) {
            audioTrack.enabled = false;
            console.log('Agent: Microphone obtained and muted by default');
          }
          
          // Store agent's audio stream globally for the toggle function
          (window as any).agentAudioStream = agentStream;
          
          // Store reference to add to peer connection later when it's established
          (window as any).agentAudioTrackToAdd = agentStream.getAudioTracks()[0];
        } catch (error) {
          console.error('Agent: Failed to get microphone access:', error);
          toast({
            title: 'Microphone Access Required',
            description: 'Please allow microphone access to communicate with the user.',
            variant: 'destructive'
          });
        }
        
        // Join as receiver for WebRTC
        socketConnection.emit('join-as-receiver');
      }
    });

    // WebRTC signaling events (legacy - for direct streaming)
    socketConnection.on('sender-joined', async () => {
      console.log('Agent: User joined as sender, joining as receiver...');
      setSessionState('active');
      setIsVideoSessionActive(true);
      
      // Start agent's own audio stream for communication
      try {
        console.log('Agent: Requesting microphone access...');
        const agentStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false
        });
        
        // Mute by default
        const audioTrack = agentStream.getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.enabled = false;
          console.log('Agent: Microphone obtained and muted by default');
        }
        
        // Store agent's audio stream globally for the toggle function
        (window as any).agentAudioStream = agentStream;
        
        // Store reference to add to peer connection later when it's established
        (window as any).agentAudioTrackToAdd = agentStream.getAudioTracks()[0];
      } catch (error) {
        console.error('Agent: Failed to get microphone access:', error);
        toast({
          title: 'Microphone Access Required',
          description: 'Please allow microphone access to communicate with the user.',
          variant: 'destructive'
        });
      }
      
      socketConnection.emit('join-as-receiver');
    });

    socketConnection.on('offer', async (offer) => {
      console.log('Agent: Received WebRTC offer from user');
      try {
        await setRemoteDescription(offer);
        
        // Add agent's audio track to peer connection if available
        const agentAudioTrack = (window as any).agentAudioTrackToAdd;
        const peerConnection = (window as any).peerConnection;
        if (agentAudioTrack && peerConnection) {
          try {
            peerConnection.addTrack(agentAudioTrack, (window as any).agentAudioStream);
            console.log('Agent: Added agent audio track to peer connection');
          } catch (error) {
            console.log('Agent: Failed to add audio track:', error);
          }
        }
        
        const answer = await createAnswer();
        socketConnection.emit('answer', answer);
        console.log('Agent: Sent WebRTC answer back to user');
      } catch (error) {
        console.error('Failed to handle offer:', error);
      }
    });

    // Handle ICE candidates from user
    socketConnection.on('ice-candidate', async (data) => {
      console.log('Agent: Received ICE candidate from user');
      try {
        await addIceCandidate(data.candidate);
      } catch (error) {
        console.error('Failed to add ICE candidate:', error);
      }
    });

    // Set up ICE candidate sending for agent
    const sendIceCandidates = (candidate: RTCIceCandidate) => {
      socketConnection.emit('ice-candidate', { candidate });
      console.log('Agent: Sent ICE candidate to user');
    };
    
    // Store function globally for WebRTC hook to use
    (window as any).sendIceCandidate = sendIceCandidates;

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Query active sessions
  const { data: activeSessions = [] } = useQuery({
    queryKey: ['/api/sessions'],
    refetchInterval: 5000
  }) as { data: any[] };

  // Create session mutation
  const createSessionMutation = useMutation({
    mutationFn: async (data: any) => {
      console.log('Creating session with data:', data);
      const response = await apiRequest('POST', '/api/sessions', data);
      console.log('Response status:', response.status, response.headers.get('content-type'));
      
      // Check if response is actually JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        console.error('API returned non-JSON response:', contentType);
        throw new Error('Server returned HTML instead of JSON - API endpoint issue');
      }
      
      return response.json();
    },
    onSuccess: (session: any) => {
      console.log('Agent: Session created:', session.pin);
      setCurrentSession(session);
      setSessionState('waiting');
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
      toast({
        title: 'Session Created',
        description: `Session PIN: ${session.pin}. Share this with the user.`
      });
      
      // Join session via Socket as host
      if (socket) {
        console.log('🔴 AGENT: Joining session as host with PIN:', session.pin);
        socket.emit('join-as-host', session.pin);
        
        // Also join the session room with host role using join-session
        socket.emit('join-session', {
          sessionId: session.pin,
          role: 'host',
          userId: 'agent-' + Date.now()
        });
        console.log('🔴 AGENT: Also joined session room as host');
      }
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to Create Session',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  // Handle socket messages
  useEffect(() => {
    if (!socket) return;

    socket.on('user-joined', (data) => {
      console.log('Agent: User joined session');
      setIsVideoSessionActive(true);
      toast({
        title: 'User Connected',
        description: 'User has joined the session successfully.'
      });
    });

    // Handle when user leaves session
    socket.on('user-left', (data) => {
      console.log('Agent: User left session');
      setIsVideoSessionActive(false);
      setSessionState('lobby');
      setCurrentSession(null);
      cleanup(); // Clean up WebRTC connections
      toast({
        title: 'User Disconnected',
        description: 'User has left the session. You have been returned to the dashboard.'
      });
    });

    // Handle when session ends (empty room)
    socket.on('session-ended', () => {
      console.log('Agent: Session ended');
      setIsVideoSessionActive(false);
      setSessionState('lobby');
      setCurrentSession(null);
      cleanup(); // Clean up WebRTC connections
      
      // Invalidate sessions query to refresh the dashboard
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
      
      toast({
        title: 'Session Ended',
        description: 'Session has been terminated. You have been returned to the dashboard.'
      });
    });

    // Listen for session list updates
    socket.on('sessions-updated', () => {
      console.log('Agent: Sessions list updated');
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
    });

    socket.on('clear-annotations', () => {
      console.log('Agent: Received clear-annotations message');
      // Clear agent's annotation canvas stored annotations
      if ((window as any).clearAgentAnnotationCanvas) {
        (window as any).clearAgentAnnotationCanvas();
      }
    });

    return () => {
      socket.off('user-joined');
      socket.off('user-left');
      socket.off('session-ended');
      socket.off('clear-annotations');
      socket.off('sessions-updated');
    };
  }, [socket, cleanup]);

  // Session timer effect
  useEffect(() => {
    if (!currentSession || !isVideoSessionActive) return;

    const startTime = new Date();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime.getTime();
      const minutes = Math.floor(elapsed / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);
      setSessionTimer(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [currentSession, isVideoSessionActive]);

  // Handle fullscreen state changes
  useEffect(() => {
    // Force video container to re-calculate dimensions when fullscreen state changes
    const video = document.querySelector('video');
    if (video && remoteStream && (video as any).updateDimensions) {
      setTimeout(() => {
        (video as any).updateDimensions();
      }, 100);
    }

    // Listen for fullscreen changes (like Escape key) with all browser prefixes
    const handleFullscreenChange = () => {
      const isInFullscreen = !!(
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).mozFullScreenElement ||
        (document as any).msFullscreenElement
      );
      
      if (!isInFullscreen && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    // Add event listeners for all browser prefixes
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, [isFullscreen, remoteStream]);

  const handleGeneratePin = () => {
    createSessionMutation.mutate({
      sessionType: 'Hardware Troubleshooting',
      estimatedDuration: '30 minutes'
    });
  };

  // Agent microphone toggle function for talking to user
  const toggleAgentMic = () => {
    const agentStream = (window as any).agentAudioStream;
    if (agentStream) {
      const audioTracks = agentStream.getAudioTracks();
      if (audioTracks.length > 0) {
        const audioTrack = audioTracks[0];
        audioTrack.enabled = !audioTrack.enabled;
        setIsAgentMicMuted(!audioTrack.enabled);
        console.log('🎙️ Agent: Own microphone', audioTrack.enabled ? 'unmuted' : 'muted');
      }
    } else {
      toast({
        title: 'Microphone Not Available',
        description: 'Please refresh and allow microphone access when prompted.',
        variant: 'destructive'
      });
    }
  };

  const handleAnnotation = (data: AnnotationData) => {
    if (currentSession && socket) {
      // Update local frozen state for freeze/unfreeze commands
      if (data.type === 'freeze') {
        setIsFrozen(true);
        // Pause the video on agent side too
        const video = (window as any).agentVideoElement;
        if (video) {
          video.pause();
          console.log('Agent: Video paused for freeze');
        }
      } else if (data.type === 'unfreeze') {
        setIsFrozen(false);
        // Resume the video on agent side immediately
        const video = (window as any).agentVideoElement;
        if (video && video.paused) {
          console.log('Agent: Resuming paused video');
          video.play().catch((e: any) => {
            console.error('Agent: Video play failed:', e);
          });
        }
      }
      
      // Clamp coordinates to canvas bounds (180x320)
      let clampedData = { ...data };
      
      if (data.type === 'circle' && data.center) {
        clampedData.center = {
          x: Math.max(0, Math.min(180, data.center.x)),
          y: Math.max(0, Math.min(320, data.center.y))
        };
        clampedData.radius = Math.max(0, Math.min(15, data.radius || 0)); // Limit radius to 15px max
        console.log('Agent: Clamped circle:', data.center, '→', clampedData.center);
      } else if (data.type === 'pen' && data.points) {
        clampedData.points = data.points.map((point: any) => ({
          x: Math.max(0, Math.min(180, point.x)),
          y: Math.max(0, Math.min(320, point.y))
        }));
        

      } else if (data.type === 'square' && data.startPoint) {
        clampedData.startPoint = {
          x: Math.max(0, Math.min(180, data.startPoint.x)),
          y: Math.max(0, Math.min(320, data.startPoint.y))
        };
        clampedData.width = Math.max(0, Math.min(180, data.width || 0));
        clampedData.height = Math.max(0, Math.min(320, data.height || 0));
      }
      
      const annotationData = {
        ...clampedData,
        sessionId: currentSession.pin
      };
      console.log('Agent: Sending clamped annotation to session', currentSession.pin, annotationData);
      socket.emit('annotation-draw', annotationData);
      
      // If it's a clear command, also clear the agent's canvas
      if (data.type === 'clear') {
        console.log('Agent: Processing clear command for local canvas');
        if ((window as any).handleAgentAnnotation) {
          console.log('Agent: Calling handleAgentAnnotation');
          (window as any).handleAgentAnnotation(data);
        } else {
          console.log('Agent: handleAgentAnnotation not found');
        }
      }
    }
  };

  const handleClearAnnotations = () => {
    console.log('Agent: Clear All button clicked - performing complete clear');
    
    // 1. Clear all canvases on the DOM immediately
    const agentCanvases = document.querySelectorAll('canvas');
    console.log(`Agent: Found ${agentCanvases.length} canvas elements to clear`);
    agentCanvases.forEach((canvas, index) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        console.log(`Agent: DOM cleared canvas ${index + 1}`);
      }
    });
    
    // 2. Force all annotation components to reset their stored annotations
    // Clear all possible global handlers
    if ((window as any).clearAgentAnnotationCanvas) {
      (window as any).clearAgentAnnotationCanvas();
      console.log('Agent: Called clearAgentAnnotationCanvas');
    }
    if ((window as any).handleAgentAnnotation) {
      (window as any).handleAgentAnnotation({ type: 'clear' });
      console.log('Agent: Called handleAgentAnnotation with clear');
    }
    if ((window as any).clearAnnotations) {
      (window as any).clearAnnotations();
      console.log('Agent: Called clearAnnotations');
    }
    
    // 3. Send clear message to users
    if (currentSession && socket) {
      console.log('Agent: Sending clear-annotations message to session:', currentSession.pin);
      socket.emit('clear-annotations', { sessionId: currentSession.pin });
    }
    
    console.log('Agent: Complete clear operation finished');
  };

  const handleEndSession = () => {
    console.log('🔴 AGENT: Ending session and cleaning up...');
    console.log('🔴 Current session:', currentSession);
    console.log('🔴 Socket exists:', !!socket);
    
    // Cleanup WebRTC peer connection and streams
    cleanup();
    
    // Notify server about ending session
    if (currentSession && socket) {
      console.log('🔴 AGENT: Emitting end-session event with session ID:', currentSession.pin);
      socket.emit('end-session', {
        sessionId: currentSession.pin
      });
      
      // Clean up socket event listeners
      socket.off('sender-joined');
      socket.off('offer');
      socket.off('ice-candidate');
    } else {
      console.log('🔴 AGENT: Cannot end session - missing currentSession or socket');
    }
    
    // Reset session state
    setCurrentSession(null);
    setIsVideoSessionActive(false);
    setSessionState('lobby');
    
    // Show confirmation toast
    toast({
      title: 'Session Ended Successfully',
      description: 'The session has been terminated and the user has been notified. You can create a new session when needed.',
      variant: 'default'
    });
    
    console.log('🔴 AGENT: Session ended and cleaned up');
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Dashboard Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 hexaware-gradient rounded-xl flex items-center justify-center shadow-sm">
              <i className="fas fa-eye text-white text-lg"></i>
            </div>
            <div>
              <h1 className="hexaware-logo-text text-4xl text-foreground mb-1">AugVue</h1>
              <p className="hexaware-subtitle text-sm">A Hexaware Product</p>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            {user && (
              <div className="text-sm text-muted-foreground">
                Welcome, {user.name}
              </div>
            )}
            <ThemeToggle />
            <Button 
              onClick={logout}
              variant="outline"
              size="sm"
              data-testid="button-logout"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>

        {/* Divider */}
        <div className="border-b border-border mb-8"></div>

        {/* Page Title */}
        <div className="mb-6">
          <h2 className="hexaware-hero-text text-xl text-foreground">Agent Portal</h2>
        </div>

        {/* Session State Management */}
        {sessionState === 'lobby' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* PIN Generation Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Generate Session PIN
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                    <i className="fas fa-plus text-primary"></i>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Session Type</label>
                  <Select>
                    <SelectTrigger>
                      <SelectValue placeholder="Select session type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hardware">Hardware Troubleshooting</SelectItem>
                      <SelectItem value="printer">Printer Issues</SelectItem>
                      <SelectItem value="network">Network Configuration</SelectItem>
                      <SelectItem value="assembly">Assembly Line Support</SelectItem>
                      <SelectItem value="general">General Support</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Duration</label>
                  <Select>
                    <SelectTrigger>
                      <SelectValue placeholder="Select duration" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15">15 minutes</SelectItem>
                      <SelectItem value="30">30 minutes</SelectItem>
                      <SelectItem value="45">45 minutes</SelectItem>
                      <SelectItem value="60">60 minutes</SelectItem>
                      <SelectItem value="custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <Button 
                  onClick={handleGeneratePin}
                  disabled={createSessionMutation.isPending}
                  className="w-full hexaware-button"
                >
                  {createSessionMutation.isPending ? 'Generating...' : 'Generate PIN'}
                </Button>
                

              </CardContent>
            </Card>

            {/* Instructions Panel */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <i className="fas fa-info-circle text-primary"></i>
                  <span>How to Use AugVue</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Step-by-step instructions */}
                <div>
                  <h3 className="font-semibold text-lg mb-3 text-foreground">Getting Started</h3>
                  <div className="space-y-3">
                    <div className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0 mt-0.5">1</div>
                      <div>
                        <p className="font-medium text-foreground">Generate a Session PIN</p>
                        <p className="text-sm text-muted-foreground">Click "Generate PIN" to create a new support session. Share this PIN with the user who needs assistance.</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0 mt-0.5">2</div>
                      <div>
                        <p className="font-medium text-foreground">Wait for User Connection</p>
                        <p className="text-sm text-muted-foreground">The user will enter the PIN on their device and connect their camera to start the session.</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0 mt-0.5">3</div>
                      <div>
                        <p className="font-medium text-foreground">Provide Remote Assistance</p>
                        <p className="text-sm text-muted-foreground">Once connected, you'll see the user's camera feed and can use annotation tools to guide them.</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t pt-6">
                  <h3 className="font-semibold text-lg mb-3 text-foreground">Available Tools During Session</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900 rounded-lg flex items-center justify-center">
                          <i className="fas fa-pen text-blue-600 dark:text-blue-400 text-sm"></i>
                        </div>
                        <div>
                          <p className="font-medium text-foreground">Drawing Tools</p>
                          <p className="text-xs text-muted-foreground">Pen, highlighter, shapes, arrows, and text</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-green-100 dark:bg-green-900 rounded-lg flex items-center justify-center">
                          <i className="fas fa-pause text-green-600 dark:text-green-400 text-sm"></i>
                        </div>
                        <div>
                          <p className="font-medium text-foreground">Freeze Video</p>
                          <p className="text-xs text-muted-foreground">Pause the video feed for precise annotations</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-orange-100 dark:bg-orange-900 rounded-lg flex items-center justify-center">
                          <i className="fas fa-camera-rotate text-orange-600 dark:text-orange-400 text-sm"></i>
                        </div>
                        <div>
                          <p className="font-medium text-foreground">Switch Camera</p>
                          <p className="text-xs text-muted-foreground">Toggle between front/back camera views</p>
                        </div>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-red-100 dark:bg-red-900 rounded-lg flex items-center justify-center">
                          <i className="fas fa-eraser text-red-600 dark:text-red-400 text-sm"></i>
                        </div>
                        <div>
                          <p className="font-medium text-foreground">Clear Annotations</p>
                          <p className="text-xs text-muted-foreground">Remove all drawings from the screen</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-purple-100 dark:bg-purple-900 rounded-lg flex items-center justify-center">
                          <i className="fas fa-microphone text-purple-600 dark:text-purple-400 text-sm"></i>
                        </div>
                        <div>
                          <p className="font-medium text-foreground">Audio Controls</p>
                          <p className="text-xs text-muted-foreground">Mute/unmute communication</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center">
                          <i className="fas fa-times text-gray-600 dark:text-gray-400 text-sm"></i>
                        </div>
                        <div>
                          <p className="font-medium text-foreground">End Session</p>
                          <p className="text-xs text-muted-foreground">Terminate the support session</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                  <div className="flex items-start space-x-2">
                    <i className="fas fa-lightbulb text-blue-600 dark:text-blue-400 text-sm mt-0.5"></i>
                    <div>
                      <p className="font-medium text-blue-900 dark:text-blue-100">Pro Tip</p>
                      <p className="text-sm text-blue-800 dark:text-blue-200">Use the freeze function when you need to make precise annotations or when the user needs time to follow your instructions.</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
        
        {/* Waiting for User State */}
        {sessionState === 'waiting' && currentSession && (
          <div className="flex flex-col items-center justify-center py-16 space-y-6">
            <Card className="w-full max-w-md hexaware-card">
              <CardContent className="p-8 text-center">
                <div className="w-16 h-16 hexaware-gradient rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
                  <i className="fas fa-clock text-white text-2xl animate-pulse"></i>
                </div>
                
                <CardTitle className="mb-4 hexaware-hero-text">Waiting for User</CardTitle>
                <p className="hexaware-subtitle mb-6">
                  Session PIN has been created. Share this PIN with the user to start the video session.
                </p>
                
                <div className="p-6 bg-primary/5 border border-primary/20 rounded-lg mb-6">
                  <p className="text-sm font-medium text-primary mb-2">Session PIN</p>
                  <p className="text-4xl font-bold text-primary font-mono tracking-wider">
                    {currentSession.pin}
                  </p>
                  <p className="text-sm text-primary/70 mt-2">
                    User can enter this PIN to join the session
                  </p>
                </div>
                
                <Button 
                  onClick={() => { setCurrentSession(null); setSessionState('lobby'); }}
                  variant="outline"
                  className="w-full"
                >
                  Cancel Session
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
        
        {/* Active Video Session State */}
        {sessionState === 'active' && (
          <div className="space-y-6">
            {isFullscreen ? (
              // Fullscreen mode - single video layout
              <Card>
                <CardContent className="p-0">
                  {remoteStream ? (
                    <div className="fixed inset-0 z-50 bg-black video-fullscreen-container flex justify-center items-center">
                      <div className="relative overflow-hidden">
                        {/* Fullscreen Toggle Button */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsFullscreen(false)}
                          className="absolute top-2 right-2 z-30 bg-black/50 hover:bg-black/70 text-white border-white/20"
                          data-testid="button-fullscreen-toggle"
                        >
                          <Minimize className="w-4 h-4" />
                        </Button>
                        
                        <video 
                          ref={(video) => {
                            if (video && remoteStream && video.srcObject !== remoteStream) {
                              video.srcObject = remoteStream;
                              // Store video reference globally for freeze control
                              (window as any).agentVideoElement = video;
                            }
                          }}
                          autoPlay
                          playsInline
                          muted
                          style={{ objectFit: 'contain', objectPosition: 'center' }}
                        />
                        
                        {/* Annotation Canvas Overlay */}
                        <AnnotationCanvas
                          width={800}
                          height={600}
                          isAdmin={true}
                          onAnnotation={handleAnnotation}
                          className="absolute top-0 left-0 w-full h-full pointer-events-auto z-20"

                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-64 bg-gray-100 rounded-lg">
                      <div className="text-center text-gray-500">
                        <div className="text-4xl mb-2">📱</div>
                        <p>Waiting for user to connect camera...</p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              // Normal mode - side-by-side layout
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                {/* Main Video Feed - Takes 3/4 width on large screens */}
                <div className="lg:col-span-3">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between">
                        User's Camera Feed
                        <div className="flex items-center space-x-2">
                          <Badge variant="default" className="bg-green-500">
                            <div className="w-2 h-2 bg-white rounded-full mr-1 animate-pulse"></div>
                            Live
                          </Badge>
                          {isFrozen && (
                            <Badge variant="secondary" className="bg-blue-500">
                              ❄️ Screen Frozen
                            </Badge>
                          )}
                        </div>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-2">
                      {remoteStream ? (
                        <div className="flex justify-center items-center">
                          <div className="relative overflow-hidden rounded-lg">
                            {/* Fullscreen Toggle Button */}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setIsFullscreen(true)}
                              className="absolute top-2 right-2 z-30 bg-black/50 hover:bg-black/70 text-white border-white/20"
                              data-testid="button-fullscreen-toggle"
                            >
                              <Maximize className="w-4 h-4" />
                            </Button>
                            
                            <video 
                              ref={(video) => {
                                // Set the videoRef for coordinate transformations
                                if (videoRef.current !== video) {
                                  (videoRef as any).current = video;
                                }
                                
                                if (video && remoteStream && video.srcObject !== remoteStream) {
                                  video.srcObject = remoteStream;
                                  // Store video reference globally for freeze control
                                  (window as any).agentVideoElement = video;
                                  
                                  const updateVideoDimensions = () => {
                                    const aspectRatio = video.videoWidth / video.videoHeight;
                                    const container = video.parentElement;
                                    if (container) {
                                      const maxHeight = Math.min(window.innerHeight * 0.8, 800);
                                      const calculatedWidth = maxHeight * aspectRatio;
                                      
                                      container.style.height = `${maxHeight}px`;
                                      container.style.width = `${calculatedWidth}px`;
                                      video.style.width = `${calculatedWidth}px`;
                                      video.style.height = `${maxHeight}px`;
                                      
                                      // Update annotation canvas to match video dimensions
                                      const canvas = container.querySelector('canvas');
                                      if (canvas) {
                                        canvas.width = calculatedWidth;
                                        canvas.height = maxHeight;
                                        canvas.style.width = `${calculatedWidth}px`;
                                        canvas.style.height = `${maxHeight}px`;
                                      }
                                    }
                                  };

                                  video.addEventListener('loadedmetadata', updateVideoDimensions, { once: true });
                                  
                                  // Also send video dimensions to user for coordinate mapping
                                  video.addEventListener('loadedmetadata', () => {
                                    if (socket && currentSession) {
                                      console.log('Agent: Sending video dimensions to user:', video.videoWidth, 'x', video.videoHeight);
                                      // Use fixed dimensions that match the most common mobile video size
                                      socket.emit('video-dimensions', {
                                        sessionId: currentSession.pin,
                                        width: 180,
                                        height: 320
                                      });
                                      
                                      console.log('Agent: Using fixed 180x320 coordinate system for stable mapping');
                                    }
                                  }, { once: true });
                                }
                              }}
                              autoPlay
                              playsInline
                              className="rounded-lg"
                              style={{
                                objectFit: 'cover',
                                objectPosition: 'center',
                                backgroundColor: 'transparent'
                              }}
                            />
                            
                            {/* Annotation Canvas Overlay */}
                            <AnnotationCanvas
                              width={180}
                              height={320}
                              isAdmin={true}
                              onAnnotation={handleAnnotation}
                              className="absolute top-0 left-0 w-full h-full pointer-events-auto z-20"
                              currentTool={currentTool}
                              onToolChange={setCurrentTool}
                              currentColor={currentColor}
                              onColorChange={setCurrentColor}
                              brushSize={brushSize}
                              onBrushSizeChange={setBrushSize}
                              onClearCanvas={handleClearAnnotations}
                              isFrozen={isFrozen}
                              videoRef={videoRef}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center h-64 bg-gray-100 rounded-lg">
                          <div className="text-center text-gray-500">
                            <div className="text-4xl mb-2">📱</div>
                            <p>Waiting for user to connect camera...</p>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
                
                {/* Annotation Tools Side Panel - Takes 1/4 width on large screens */}
                <div className="lg:col-span-1">
                  <Card className="h-fit sticky top-4">
                    <CardHeader>
                      <CardTitle className="text-lg">Annotation Tools</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4">
                      {isVideoSessionActive && remoteStream ? (
                        <AnnotationCanvas
                          width={180}
                          height={320}
                          isAdmin={true}
                          onAnnotation={handleAnnotation}
                          toolsOnly={true}
                          currentTool={currentTool}
                          onToolChange={setCurrentTool}
                          currentColor={currentColor}
                          onColorChange={setCurrentColor}
                          brushSize={brushSize}
                          onBrushSizeChange={setBrushSize}
                          onClearCanvas={handleClearAnnotations}
                          isFrozen={isFrozen}
                          videoRef={videoRef}
                          isAgentMicMuted={isAgentMicMuted}
                          onToggleAgentMic={toggleAgentMic}
                        />
                      ) : (
                        <div className="text-center text-gray-500 py-4">
                          <p className="text-sm">Tools appear when user connects</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Session Controls */}
        {isVideoSessionActive && (
          <Card className="mt-8">
            <CardHeader>
              <CardTitle>Session Controls</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2">
                    <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="text-sm font-medium">Session Active - {sessionTimer}</span>
                  </div>
                  <Badge variant="outline">PIN: {currentSession?.pin}</Badge>
                </div>
                
                <div className="flex items-center space-x-3">
                  <Button onClick={handleEndSession} variant="destructive">
                    <i className="fas fa-stop mr-2"></i>
                    End Session
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Footer */}
        <div className="mt-16 text-center">
          <p className="hexaware-subtitle">Professional Remote Assistance Platform • A Hexaware Product</p>
        </div>
      </div>
    </div>
  );
}