import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useWebSocket } from '@/hooks/use-websocket';
import { useWebRTC } from '@/hooks/use-webrtc';
import { VideoStream } from '@/components/video-stream';
import { DirectVideoDisplay } from '@/components/direct-video-display';
import { AnnotationCanvas, AnnotationData } from '@/components/annotation-canvas';
import { apiRequest, queryClient } from '@/lib/queryClient';
import type { Session } from '@shared/schema';

export default function AdminPortal() {
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [sessionNotes, setSessionNotes] = useState('');
  const [isVideoSessionActive, setIsVideoSessionActive] = useState(false);
  const [sessionTimer, setSessionTimer] = useState('00:00');
  const [latestSessionData, setLatestSessionData] = useState<Session | null>(null);
  
  const { toast } = useToast();

  // WebSocket connection
  const { isConnected, connect, sendMessage } = useWebSocket({
    onMessage: (message) => {
      switch (message.type) {
        case 'user-joined':
          console.log('Admin received user-joined message:', message, 'currentSession:', currentSession?.id);
          if (message.role === 'user') {
            if (currentSession) {
              console.log('User joined session - activating video session');
              toast({
                title: 'User Connected',
                description: 'User has joined the session successfully.'
              });
              setIsVideoSessionActive(true);
              startWebRTC();
            } else {
              console.log('User joined but no current session set');
              // Use latest session data if available
              if (latestSessionData) {
                console.log('Using latest session data to activate session:', latestSessionData.id);
                setCurrentSession(latestSessionData);
                setIsVideoSessionActive(true);
                toast({
                  title: 'User Connected',
                  description: 'User has joined the session successfully.'
                });
                console.log('Force starting WebRTC for session');
                startWebRTC();
              } else {
                // Force activate session if there's an active session available
                console.log('Available active sessions:', activeSessions?.length);
                const activeSession = activeSessions?.find(s => s.status === 'active');
                if (activeSession) {
                  console.log('Found active session, setting as current and activating:', activeSession.id);
                  setCurrentSession(activeSession);
                  setIsVideoSessionActive(true);
                  toast({
                    title: 'User Connected',
                    description: 'User has joined the session successfully.'
                  });
                  console.log('Force starting WebRTC for session');
                  startWebRTC();
                } else {
                  console.log('No active sessions found in activeSessions array');
                }
              }
            }
          }
          break;
        
        case 'session-ended':
          setCurrentSession(null);
          setIsVideoSessionActive(false);
          stopWebRTC();
          toast({
            title: 'Session Ended',
            description: 'The session has been terminated.'
          });
          break;
        
        case 'session-state':
          console.log('Admin received session-state:', message.session);
          console.log('Current currentSession state:', currentSession?.id);
          if (message.session) {
            console.log('Setting current session from session-state message');
            setCurrentSession(message.session);
            setLatestSessionData(message.session);
          }
          break;

        case 'webrtc-signal':
          console.log('Admin received WebRTC signal:', message.data?.type, 'from:', message.from);
          console.log('Full WebRTC message:', message);
          handleWebSocketMessage(message);
          break;
      }
    }
  });

  // WebRTC connection
  const { localStream, remoteStream, connectionState, startLocalVideo, createOffer, closeConnection, handleWebSocketMessage } = useWebRTC({
    sessionId: currentSession?.id || '',
    role: 'admin',
    onRemoteStream: (stream) => {
      console.log('Admin received remote stream from user:', stream);
      console.log('Stream tracks:', stream.getTracks().map(t => `${t.kind}: ${t.label}`));
      setIsVideoSessionActive(true);
      toast({
        title: 'Video Stream Connected',
        description: 'Now receiving user camera feed.'
      });
    },
    onConnectionStateChange: (state) => {
      console.log('Admin WebRTC connection state changed:', state);
      if (state === 'connected') {
        console.log('WebRTC peer connection established successfully');
      } else if (state === 'failed') {
        console.error('WebRTC connection failed');
        toast({
          title: 'Connection Failed',
          description: 'Failed to establish video connection with user.',
          variant: 'destructive'
        });
      }
    },
    sendMessage
  });

  // Fetch active sessions
  const { data: activeSessions = [] } = useQuery<Session[]>({
    queryKey: ['/api/sessions/active'],
    refetchInterval: 5000,
  });

  // Create session mutation
  const createSessionMutation = useMutation({
    mutationFn: async (data: { sessionType: string; estimatedDuration: string }) => {
      const response = await apiRequest('POST', '/api/sessions', data);
      return response.json();
    },
    onSuccess: (session: Session) => {
      console.log('Admin: Session created, auto-joining...', session.id);
      setCurrentSession(session);
      
      // Automatically join the session as admin
      sendMessage({
        type: 'join-session',
        sessionId: session.id,
        role: 'admin',
        userId: 'admin-user'
      });
      
      toast({
        title: 'PIN Generated Successfully',
        description: `Session PIN: ${session.pin}`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/sessions/active'] });
    },
    onError: () => {
      toast({
        title: 'Error',
        description: 'Failed to generate PIN. Please try again.',
        variant: 'destructive'
      });
    }
  });

  // Connect WebSocket on component mount
  useEffect(() => {
    console.log('Admin: Connecting WebSocket...');
    connect();
  }, []);

  // Session timer effect
  useEffect(() => {
    if (!currentSession || !isVideoSessionActive) return;

    const startTime = currentSession.connectedAt ? new Date(currentSession.connectedAt) : new Date();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime.getTime();
      const minutes = Math.floor(elapsed / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);
      setSessionTimer(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [currentSession, isVideoSessionActive]);

  // Connect to WebSocket on mount
  useEffect(() => {
    if (!isConnected) {
      connect();
    }
  }, [isConnected, connect]);

  const handleGeneratePin = () => {
    createSessionMutation.mutate({
      sessionType: 'Hardware Troubleshooting',
      estimatedDuration: '30 minutes'
    });
  };

  const handleJoinSession = (session: Session) => {
    console.log('Admin joining session:', session.id);
    setCurrentSession(session);
    sendMessage({
      type: 'join-session',
      sessionId: session.id,
      role: 'admin',
      userId: 'admin-user'
    });
    
    if (!isVideoSessionActive) {
      setIsVideoSessionActive(true);
      startWebRTC();
    }
  };

  const handleFreezeScreen = (frozen: boolean) => {
    if (currentSession) {
      sendMessage({
        type: 'freeze-screen',
        frozen
      });
    }
  };

  const handleAnnotation = (data: AnnotationData) => {
    if (currentSession) {
      sendMessage({
        type: 'annotation',
        annotationType: data.type,
        data: data
      });
    }
  };

  const handleClearAnnotations = () => {
    if (currentSession) {
      sendMessage({
        type: 'clear-annotations'
      });
    }
  };

  const handleEndSession = () => {
    if (currentSession) {
      sendMessage({
        type: 'end-session'
      });
      
      setCurrentSession(null);
      setIsVideoSessionActive(false);
      stopWebRTC();
    }
  };

  const startWebRTC = async () => {
    try {
      // Admin doesn't need to share camera - they just receive user's stream
      // Just initialize the peer connection without local video
      toast({
        title: 'Preparing Session',
        description: 'Waiting for user to connect and share their camera...'
      });
      
      // Admin just waits for user's offer - no need to create one
    } catch (error: any) {
      console.error('Error starting WebRTC:', error);
      
      toast({
        title: 'Connection Error',
        description: 'Failed to prepare video session.',
        variant: 'destructive'
      });
    }
  };

  const stopWebRTC = () => {
    closeConnection();
  };



  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 bg-gradient-to-br from-primary to-blue-600 rounded-lg flex items-center justify-center">
                  <i className="fas fa-eye text-white text-sm"></i>
                </div>
                <h1 className="text-xl font-bold text-gray-900">AugVue</h1>
              </div>
              <span className="text-sm text-gray-500">Admin Portal</span>
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                <span className="text-sm text-gray-600">
                  {isConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Dashboard Header */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Admin Dashboard</h2>
          <p className="text-gray-600">Generate PINs, manage sessions, and provide remote visual assistance</p>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Active Sessions</p>
                  <p className="text-2xl font-bold text-gray-900">{activeSessions.length}</p>
                </div>
                <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                  <i className="fas fa-video text-primary"></i>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Connection Quality</p>
                  <p className="text-2xl font-bold text-gray-900">Good</p>
                </div>
                <div className="w-12 h-12 bg-green-500/10 rounded-lg flex items-center justify-center">
                  <i className="fas fa-signal text-green-500"></i>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Current Session</p>
                  <p className="text-2xl font-bold text-gray-900">{sessionTimer}</p>
                </div>
                <div className="w-12 h-12 bg-blue-500/10 rounded-lg flex items-center justify-center">
                  <i className="fas fa-clock text-blue-500"></i>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Status</p>
                  <p className="text-2xl font-bold text-gray-900">Online</p>
                </div>
                <div className="w-12 h-12 bg-green-500/10 rounded-lg flex items-center justify-center">
                  <i className="fas fa-check text-green-500"></i>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {!isVideoSessionActive ? (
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
                  className="w-full"
                >
                  <i className="fas fa-key mr-2"></i>
                  {createSessionMutation.isPending ? 'Generating...' : 'Generate New PIN'}
                </Button>
              </CardContent>
            </Card>

            {/* Active Sessions */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Active Sessions
                  <Badge variant="secondary">
                    {activeSessions.length} Active
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {activeSessions.length === 0 ? (
                    <p className="text-gray-500 text-center py-4">No active sessions</p>
                  ) : (
                    activeSessions.map((session) => (
                      <div key={session.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center">
                            <i className="fas fa-user text-white text-sm"></i>
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">PIN #{session.pin}</p>
                            <p className="text-sm text-gray-500">{session.sessionType}</p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleJoinSession(session)}
                          >
                            <i className="fas fa-play-circle text-primary"></i>
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Recent Activity */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-start space-x-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900">System initialized</p>
                      <p className="text-xs text-gray-500">Just now</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Video Session Interface */
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <CardTitle>Active Session - PIN #{currentSession?.pin}</CardTitle>
                  <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <span className="text-sm text-gray-600">Connected</span>
                    <span className="text-sm text-gray-500">•</span>
                    <span className="text-sm text-gray-500">{sessionTimer}</span>
                  </div>
                </div>
                <div className="flex items-center space-x-3">
                  <Button variant="outline" size="sm">
                    <i className="fas fa-minimize mr-2"></i>Minimize
                  </Button>
                  <Button variant="destructive" size="sm" onClick={handleEndSession}>
                    <i className="fas fa-times mr-2"></i>End Session
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                {/* Video Feed with Dual Display */}
                <div className="lg:col-span-3">
                  <div className="relative">
                    {/* Direct Video Display - Simplified approach */}
                    <DirectVideoDisplay 
                      stream={remoteStream}
                      className="aspect-video rounded-lg overflow-hidden"
                    />
                    
                    {/* Debug info overlay */}
                    <div className="absolute top-2 left-2 bg-black/75 text-white text-xs p-2 rounded">
                      <div>Remote Stream: {remoteStream ? '✅' : '❌'}</div>
                      <div>Connection: {connectionState}</div>
                      <div>Session Active: {isVideoSessionActive ? '✅' : '❌'}</div>
                    </div>
                    
                    {/* Annotation Layer */}
                    <AnnotationCanvas
                      width={1920}
                      height={1080}
                      isAdmin={true}
                      onAnnotation={handleAnnotation}
                      className="absolute top-0 left-0 w-full h-full"
                    />
                  </div>
                  
                  {/* Video Quality Info */}
                  <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
                    <div className="flex items-center space-x-4">
                      <div className="flex items-center space-x-2">
                        <i className={`fas fa-signal ${remoteStream ? 'text-green-500' : 'text-yellow-500'}`}></i>
                        <span>{remoteStream ? 'Video Active' : 'Waiting for Video'}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-pencil-alt text-primary"></i>
                        <span>Annotations Synced</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span>WebRTC: {connectionState}</span>
                    </div>
                  </div>
                </div>
                
                {/* Session Notes */}
                <div className="lg:col-span-1 space-y-6">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-medium text-gray-900 mb-3">Session Notes</h4>
                    <Textarea
                      rows={4}
                      value={sessionNotes}
                      onChange={(e) => setSessionNotes(e.target.value)}
                      placeholder="Add notes about this troubleshooting session..."
                      className="resize-none"
                    />
                    <Button size="sm" className="mt-2 w-full">
                      Save Notes
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
