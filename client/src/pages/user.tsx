import { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { PinInput } from '@/components/pin-input';
import { apiRequest } from '@/lib/queryClient';
import { useWebRTC } from '@/hooks/use-webrtc.ts';
import { io, Socket } from 'socket.io-client';

type UserScreenState = 'pin-entry' | 'camera-permission' | 'active-session' | 'session-complete';

export default function UserPortal() {
  // Always start fresh - clear any stale state
  const [screenState, setScreenState] = useState<UserScreenState>('pin-entry');
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [sessionTimer, setSessionTimer] = useState('00:00');
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [socket, setSocket] = useState<Socket | null>(null);
  
  // Force reset to pin-entry on mount
  useEffect(() => {
    console.log('UserPortal: Force resetting to pin-entry state');
    setScreenState('pin-entry');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
    setSessionTimer('00:00');
    
    // Initialize socket
    const socketConnection = io();
    setSocket(socketConnection);
    
    return () => {
      socketConnection.disconnect();
    };
  }, []);
  
  const { toast } = useToast();

  // WebRTC connection using our working hook  
  const { localStream, remoteStream, startLocalStream, createOffer, setRemoteDescription, addIceCandidate } = useWebRTC();

  // Handle socket messages
  useEffect(() => {
    if (!socket) return;

    socket.on('annotation-draw', (data) => {
      console.log('User: Received annotation from agent', data);
      if ((window as any).drawAnnotation) {
        (window as any).drawAnnotation(data);
      }
    });

    socket.on('annotation-clear', () => {
      console.log('User: Clearing annotations from agent');
      if ((window as any).drawAnnotation) {
        (window as any).drawAnnotation({ type: 'clear', color: '', size: 0 });
      }
    });

    return () => {
      socket.off('annotation-draw');
      socket.off('annotation-clear');
    };
  }, [socket]);

  // Validate PIN mutation
  const validatePinMutation = useMutation({
    mutationFn: async (pin: string) => {
      const response = await apiRequest('POST', '/api/join-session', { pin, role: 'guest' });
      return response.json();
    },
    onSuccess: (session: any) => {
      console.log('User: PIN validated, joining session...', session.pin);
      setCurrentSession(session);
      setScreenState('camera-permission');
    },
    onError: (error: any) => {
      toast({
        title: 'Invalid PIN',
        description: 'The PIN you entered is invalid or expired. Please check with your support technician.',
        variant: 'destructive'
      });
    }
  });

  const handlePinComplete = (pin: string) => {
    console.log('User: PIN entered:', pin);
    validatePinMutation.mutate(pin);
  };

  const handleCameraPermission = async () => {
    try {
      console.log('User: Starting camera and WebRTC connection...');
      
      // Start local stream via WebRTC hook
      await startLocalStream();
      console.log('User: WebRTC stream started');
      
      // Join session via Socket
      if (socket && currentSession) {
        socket.emit('join-session', {
          sessionId: currentSession.pin,
          role: 'guest',
          userId: 'user-' + Date.now()
        });
        
        // Start WebRTC connection as sender
        socket.emit('join-as-sender');
        
        // Listen for receiver joined to start offer
        socket.on('receiver-joined', async () => {
          console.log('User: Agent joined as receiver, creating WebRTC offer...');
          try {
            const offer = await createOffer();
            socket.emit('offer', offer);
          } catch (error) {
            console.error('Failed to create offer:', error);
          }
        });

        // Handle WebRTC answer from agent
        socket.on('answer', async (answer) => {
          console.log('User: Received WebRTC answer from agent');
          try {
            await setRemoteDescription(answer);
          } catch (error) {
            console.error('Failed to set remote description:', error);
          }
        });

        // Handle ICE candidates from agent
        socket.on('ice-candidate', async (data) => {
          console.log('User: Received ICE candidate from agent');
          try {
            await addIceCandidate(data.candidate);
          } catch (error) {
            console.error('Failed to add ICE candidate:', error);
          }
        });

        // Set up ICE candidate sending for user
        const sendIceCandidates = (candidate: RTCIceCandidate) => {
          socket.emit('ice-candidate', { candidate });
          console.log('User: Sent ICE candidate to agent');
        };
        
        // Store function globally for WebRTC hook to use
        (window as any).sendIceCandidate = sendIceCandidates;
        
        // Join the session room so we receive annotations
        if (currentSession) {
          console.log('User: Joining session room for annotations:', currentSession.pin);
          socket.emit('join-session', {
            sessionId: currentSession.pin,
            role: 'guest',
            userId: 'user-' + Date.now()
          });
        }
      }
      
      setScreenState('active-session');
      setConnectionStatus('connected');
      
      toast({
        title: 'Connected Successfully',
        description: 'You are now connected to the support session.'
      });
    } catch (error: any) {
      console.error('Camera permission error:', error);
      
      toast({
        title: 'Camera Access Failed',
        description: 'Please allow camera access to continue with the session.',
        variant: 'destructive'
      });
      setConnectionStatus('disconnected');
    }
  };

  const handleEndSession = () => {
    if (currentSession && socket) {
      socket.emit('leave-session', {
        sessionId: currentSession.pin,
        role: 'guest'
      });
    }
    
    setScreenState('session-complete');
  };

  const handleStartNewSession = () => {
    setScreenState('pin-entry');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
  };

  // Debug logging
  console.log('UserPortal render - screenState:', screenState);
  console.log('UserPortal render - currentSession:', currentSession);

  // Simple fallback if nothing works
  if (!screenState) {
    return (
      <div className="min-h-screen bg-yellow-300 flex items-center justify-center">
        <div className="text-2xl font-bold text-black">Loading User Portal...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-red-100">
      {/* Always visible debug info */}
      <div className="fixed top-4 left-4 bg-black text-white p-2 text-sm z-50 rounded">
        <div>State: {screenState}</div>
        <div>Session: {currentSession?.pin || 'none'}</div>
        <div>Status: {connectionStatus}</div>
        <div>Component: UserPortal LOADED</div>
      </div>

      {/* Simple test content that should always show */}
      <div className="pt-20 p-4 bg-blue-100 min-h-40">
        <h1 className="text-2xl font-bold text-black mb-4">AugVue User Portal</h1>
        <p className="text-black">Current screen state: {screenState}</p>
        
        {screenState === 'pin-entry' && (
          <div className="mt-4 p-4 bg-white rounded shadow">
            <h2 className="text-lg font-semibold mb-2">PIN Entry Active</h2>
            <p>This should be visible on mobile.</p>
            <div className="mt-2">
              <PinInput onComplete={() => {}} disabled={false} />
            </div>
          </div>
        )}
      </div>

      {/* Original header - for non-active sessions */}
      {screenState !== 'active-session' && (
        <div className="bg-white shadow-sm border-b border-gray-200">
          <div className="w-full max-w-md mx-auto px-4">
            <div className="flex justify-between items-center h-16">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
                  <i className="fas fa-mobile-alt text-white text-sm"></i>
                </div>
                <h1 className="text-xl font-bold text-gray-900">AugVue</h1>
              </div>
              
              <Badge variant={connectionStatus === 'connected' ? 'default' : 'secondary'}>
                {connectionStatus}
              </Badge>
            </div>
          </div>
        </div>
      )}

      {/* Content Container - Hidden during active session */}
      {screenState !== 'active-session' && (
        <div className="w-full max-w-md mx-auto px-4 py-8 bg-yellow-100">
          {screenState === 'pin-entry' && (
          <>
            {/* User Portal Header */}
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-gradient-to-br from-primary to-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <i className="fas fa-mobile-alt text-white text-2xl"></i>
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Connect to Support</h2>
              <p className="text-gray-600">Enter the PIN provided by your support technician to start your session</p>
            </div>

            {/* PIN Entry Interface */}
            <div className="space-y-6">
              <Card>
                <CardContent className="p-6">
                  <div className="mb-6">
                    <label className="block text-sm font-medium text-gray-700 mb-3">Session PIN</label>
                    <PinInput
                      onComplete={handlePinComplete}
                      disabled={validatePinMutation.isPending}
                    />
                  </div>
                  
                  {validatePinMutation.isPending && (
                    <div className="text-center">
                      <div className="inline-flex items-center px-4 py-2 bg-yellow-50 text-yellow-800 rounded-lg">
                        <i className="fas fa-spinner fa-spin mr-2"></i>
                        Connecting to session...
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
              
              {/* Help Section */}
              <div className="bg-gray-50 rounded-xl p-4">
                <h3 className="font-medium text-gray-900 mb-2">Need Help?</h3>
                <div className="space-y-2 text-sm text-gray-600">
                  <div className="flex items-start space-x-2">
                    <i className="fas fa-info-circle text-primary mt-0.5"></i>
                    <p>Ask your support technician for a 6-digit PIN</p>
                  </div>
                  <div className="flex items-start space-x-2">
                    <i className="fas fa-clock text-primary mt-0.5"></i>
                    <p>PINs expire after 10 minutes for security</p>
                  </div>
                  <div className="flex items-start space-x-2">
                    <i className="fas fa-shield-alt text-primary mt-0.5"></i>
                    <p>Your privacy is protected during sessions</p>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {screenState === 'camera-permission' && (
          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 text-center">
                <div className="w-16 h-16 bg-green-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <i className="fas fa-camera text-green-500 text-2xl"></i>
                </div>
                <CardTitle className="mb-2">Camera Access Required</CardTitle>
                <p className="text-gray-600 mb-6">
                  We need access to your camera to show the support technician what you're seeing
                </p>
                
                <Button onClick={handleCameraPermission} className="w-full mb-3">
                  <i className="fas fa-video mr-2"></i>
                  Allow Camera Access
                </Button>
                
                <Button variant="ghost" onClick={() => setScreenState('pin-entry')} className="w-full">
                  Cancel Session
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        {screenState === 'active-session' && (
          <>
            {localStream ? (
              /* Full-Screen Camera View - Native Camera App Experience */
              <div className="fixed inset-0 bg-black z-50">
                {/* Video Stream - Full Viewport */}
                <div className="relative w-full h-full">
                  <video 
                    ref={(video) => {
                      if (video && localStream) {
                        video.srcObject = localStream;
                      }
                    }}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  
                  {/* Annotation overlay - agent annotations appear here */}
                  <div className="absolute inset-0 pointer-events-none">
                    <canvas 
                      width={1920}
                      height={1080}
                      className="w-full h-full"
                      style={{ zIndex: 10 }}
                      ref={(canvas) => {
                        if (canvas) {
                          console.log('User: Setting up annotation canvas');
                          (window as any).drawAnnotation = (data: any) => {
                            console.log('User: Drawing annotation received:', data);
                            const ctx = canvas.getContext('2d');
                            if (!ctx) return;
                            
                            if (data.type === 'clear') {
                              console.log('User: Clearing canvas');
                              ctx.clearRect(0, 0, canvas.width, canvas.height);
                              return;
                            }
                            
                            // Draw annotations from agent
                            ctx.strokeStyle = data.color || '#ff0000';
                            ctx.lineWidth = data.size || 3;
                            ctx.lineCap = 'round';
                            ctx.lineJoin = 'round';
                            
                            if (data.type === 'pen' && data.points) {
                              ctx.beginPath();
                              data.points.forEach((point: any, i: number) => {
                                // Scale points to canvas size (matching agent's 1920x1080)
                                const x = (point.x / 1920) * canvas.width;
                                const y = (point.y / 1080) * canvas.height;
                                if (i === 0) ctx.moveTo(x, y);
                                else ctx.lineTo(x, y);
                              });
                              ctx.stroke();
                              console.log('User: Drew annotation with', data.points.length, 'points');
                            }
                          };
                        }
                      }}
                    />
                  </div>
                  
                  {/* Top Status Bar - iOS Style */}
                  <div className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/60 to-transparent">
                    <div className="flex items-center justify-between p-4 pt-safe-8 md:pt-4" style={{ paddingTop: 'max(env(safe-area-inset-top), 2rem)' }}>
                      {/* Session Info */}
                      <div className="flex items-center space-x-3">
                        <div className="flex items-center space-x-2 text-white">
                          <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                          <span className="text-sm font-medium">LIVE</span>
                        </div>
                        <div className="text-white/80 text-sm">
                          PIN: {currentSession?.pin}
                        </div>
                      </div>
                      
                      {/* Connection Status */}
                      <div className="text-white/80 text-sm">
                        {connectionStatus}
                      </div>
                    </div>
                  </div>
                  
                  {/* Bottom Controls - Camera App Style */}
                  <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/60 to-transparent">
                    <div className="flex items-center justify-center p-6 pb-safe-6 md:pb-6" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 2rem)' }}>
                      {/* End Session Button - Red Phone Button Style */}
                      <button
                        onClick={handleEndSession}
                        className="w-16 h-16 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 active:scale-95"
                      >
                        <i className="fas fa-phone-slash text-white text-xl"></i>
                      </button>
                    </div>
                    
                    {/* Helper Text */}
                    <div className="text-center pb-4">
                      <p className="text-white/60 text-sm">
                        Support agent can see your camera and draw annotations
                      </p>
                    </div>
                  </div>
                  

                </div>
              </div>
            ) : (
              /* Loading State */
              <div className="space-y-6">
                <Card>
                  <CardContent className="p-6 text-center">
                    <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <i className="fas fa-camera text-blue-500 text-2xl animate-pulse"></i>
                    </div>
                    <CardTitle className="mb-2">Starting Camera...</CardTitle>
                    <p className="text-gray-600">
                      Preparing your camera feed for the support session
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}
          </>
        )}

        {screenState === 'session-complete' && (
          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 text-center">
                <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <i className="fas fa-check text-blue-500 text-2xl"></i>
                </div>
                <CardTitle className="mb-2">Session Complete</CardTitle>
                <p className="text-gray-600 mb-6">
                  Thank you for using AugVue. Your support session has ended.
                </p>
                
                <Button onClick={handleStartNewSession} className="w-full">
                  <i className="fas fa-plus mr-2"></i>
                  Start New Session
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
        </div>
      )}
    </div>
  );
}