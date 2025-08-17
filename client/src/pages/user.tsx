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
  const [isAudioMuted, setIsAudioMuted] = useState(true); // Start muted by default
  const [isFrozen, setIsFrozen] = useState(false);
  const [currentCamera, setCurrentCamera] = useState<'front' | 'back'>('front'); // Default to front camera
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  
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
  const { localStream, remoteStream, startLocalStream, createOffer, setRemoteDescription, addIceCandidate, stopLocalStream, cleanup, switchCamera: webrtcSwitchCamera } = useWebRTC();

  // Handle socket messages
  useEffect(() => {
    if (!socket) {
      console.log('User: No socket available for event listeners');
      return;
    }

    console.log('User: Setting up socket event listeners');

    const handleAnnotationDraw = (data: any) => {
      console.log('User: ===== SOCKET ANNOTATION RECEIVED =====');
      console.log('User: Annotation data:', JSON.stringify(data, null, 2));
      console.log('User: Annotation type:', data.type);
      console.log('User: Current timestamp:', Date.now());
      
      // Handle freeze/unfreeze commands
      if (data.type === 'freeze') {
        console.log('User: Screen frozen by agent');
        setIsFrozen(true);
        // Pause the video to freeze the frame
        const video = (window as any).userVideoElement;
        if (video) {
          video.pause();
          console.log('User: Video paused for freeze');
        }
        return;
      } else if (data.type === 'unfreeze') {
        console.log('User: Screen unfrozen by agent');
        setIsFrozen(false);
        // Resume the video immediately
        const video = (window as any).userVideoElement;
        if (video && video.paused) {
          console.log('User: Resuming paused video');
          video.play().catch((e: any) => {
            console.error('User: Video play failed:', e);
          });
        }
        return;
      } else if (data.type === 'clear') {
        console.log('User: Clearing annotations from agent');
        if ((window as any).clearAnnotations) {
          (window as any).clearAnnotations();
        }
        return;
      }
      
      // Regular annotation drawing
      console.log('User: Calling drawAnnotation function');
      console.log('User: drawAnnotation exists?', !!((window as any).drawAnnotation));
      if ((window as any).drawAnnotation) {
        (window as any).drawAnnotation(data);
      } else {
        console.error('User: drawAnnotation function not available!');
      }
    };

    socket.on('annotation-draw', handleAnnotationDraw);

    socket.on('annotation-clear', () => {
      console.log('User: Clearing annotations from agent (legacy)');
      if ((window as any).clearAnnotations) {
        (window as any).clearAnnotations();
      }
    });

    socket.on('clear-annotations', () => {
      console.log('User: Received clear-annotations message');
      // Clear the user's canvas immediately
      if ((window as any).clearAnnotations) {
        (window as any).clearAnnotations();
        console.log('User: Canvas cleared via clear-annotations');
      }
    });

    // Handle session ended by agent
    socket.on('session-ended', () => {
      console.log('User: Session was ended by agent, returning to PIN entry');
      
      // Stop local camera stream if active
      if (localStream) {
        console.log('User: Stopping camera due to agent session end');
        stopLocalStream();
      }
      
      // Cleanup WebRTC connections
      cleanup();
      
      // Reset to PIN entry state
      setCurrentSession(null);
      setConnectionStatus('disconnected');
      setScreenState('pin-entry');
      setSessionTimer('00:00');
      
      toast({
        title: 'Session Ended',
        description: 'The support session has been ended by the technician. You can enter a new PIN to start another session.',
        variant: 'default'
      });
    });

    // Test socket connection
    console.log('User: Testing socket connection...');
    socket.emit('test-connection', { message: 'User socket test' });
    
    socket.on('test-response', (data) => {
      console.log('User: Received test response from server:', data);
    });

    // Simple annotation debugging - just logs, no drawing
    socket.on('annotation-draw', (data) => {
      console.log('User: ===== ANNOTATION EVENT CAPTURED IN GLOBAL DEBUG LISTENER =====');
      console.log('User: Global annotation data:', data);
      console.log('User: This listener is for debugging only - actual drawing happens in session listener');
    });



    return () => {
      console.log('User: Cleaning up socket event listeners');
      socket.off('annotation-draw', handleAnnotationDraw);
      socket.off('annotation-clear');
      socket.off('clear-annotations');
      socket.off('session-ended');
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

  // Get available cameras
  const getAvailableCameras = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter(device => device.kind === 'videoinput');
      setAvailableCameras(cameras);
      console.log('Available cameras:', cameras);
      return cameras;
    } catch (error) {
      console.error('Error getting cameras:', error);
      return [];
    }
  };

  // Switch camera function using WebRTC hook
  const switchCamera = async () => {
    try {
      const newCamera = currentCamera === 'front' ? 'back' : 'front';
      console.log(`Switching from ${currentCamera} to ${newCamera} camera`);
      
      // Use WebRTC hook's switchCamera function
      await webrtcSwitchCamera(newCamera);
      
      // Update video element with new stream
      const video = (window as any).userVideoElement;
      if (video && localStream) {
        video.srcObject = localStream;
        await video.play();
      }
      
      setCurrentCamera(newCamera);
      
      toast({
        title: 'Camera Switched',
        description: `Now using ${newCamera} camera`
      });
      
    } catch (error: any) {
      console.error('Error switching camera:', error);
      toast({
        title: 'Camera Switch Failed',
        description: error.message || 'Could not switch camera. Make sure your device has multiple cameras.',
        variant: 'destructive'
      });
    }
  };

  const handleCameraPermission = async () => {
    try {
      console.log('User: Starting camera and WebRTC connection...');
      
      // Get available cameras first
      await getAvailableCameras();
      
      // Start local stream via WebRTC hook with current camera mode
      await startLocalStream(currentCamera);
      console.log('User: WebRTC stream started');
      
      // Join session via Socket
      if (socket && currentSession) {
        console.log('User: Joining socket session as guest with PIN:', currentSession.pin);
        
        // Set up annotation listener BEFORE joining the session
        const handleAnnotationDraw = (data: any) => {
          console.log('🎯 User: ===== SESSION ANNOTATION RECEIVED =====');
          console.log('🎯 User: Annotation data:', JSON.stringify(data, null, 2));
          
          // Store annotation for processing when canvas is ready
          (window as any).pendingAnnotations = (window as any).pendingAnnotations || [];
          (window as any).pendingAnnotations.push(data);
          console.log('🎯 User: Stored annotation, total pending:', (window as any).pendingAnnotations.length);
          
          // Try to process immediately if canvas is ready
          if ((window as any).processAnnotation) {
            console.log('🎯 User: Canvas ready, processing annotation immediately');
            (window as any).processAnnotation(data);
          } else {
            console.log('🎯 User: Canvas not ready, annotation stored for later processing');
          }
        };
        
        // Remove any existing listeners to avoid conflicts
        socket.off('annotation-draw');
        
        // Add session-specific listener
        socket.on('annotation-draw', handleAnnotationDraw);
        console.log('🔗 User: Added session annotation listener');
        
        // Listen for agent video dimensions to improve coordinate mapping
        socket.on('video-dimensions', (data: any) => {
          console.log('🎥 User: Received agent video dimensions:', data.width, 'x', data.height);
          (window as any).agentVideoWidth = data.width;
          (window as any).agentVideoHeight = data.height;
        });
        

        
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
    console.log('User: Ending session and cleaning up streams...');
    
    // Stop local camera stream
    if (localStream) {
      console.log('User: Stopping local camera stream');
      stopLocalStream();
    }
    
    // Cleanup WebRTC peer connection
    cleanup();
    
    // Notify server about leaving session
    if (currentSession && socket) {
      socket.emit('leave-session', {
        sessionId: currentSession.pin,
        role: 'guest'
      });
      
      // Clean up socket event listeners
      socket.off('receiver-joined');
      socket.off('answer');
      socket.off('ice-candidate');
    }
    
    // Reset state
    setCurrentSession(null);
    setConnectionStatus('disconnected');
    setScreenState('session-complete');
    
    console.log('User: Session ended and streams cleaned up');
  };

  const handleStartNewSession = () => {
    setScreenState('pin-entry');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
  };

  const toggleAudioMute = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioMuted(!audioTrack.enabled);
        console.log('🎙️ Audio', audioTrack.enabled ? 'unmuted' : 'muted');
      }
    }
  };

  return (
    <div className="h-screen bg-gray-50 flex flex-col overflow-hidden overscroll-none">

      {/* Clean header - for non-active sessions */}
      {screenState !== 'active-session' && (
        <div className="bg-white flex-shrink-0 px-4 py-3">
          <div className="flex items-center space-x-2">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center">
              <i className="fas fa-eye text-white text-lg"></i>
            </div>
            <h1 className="text-2xl font-bold text-gray-900">AugVue</h1>
          </div>
        </div>
      )}

      {/* Content Container - Full screen utilization */}
      {screenState !== 'active-session' && (
        <div className="flex-1 flex items-center justify-center px-4" style={{ paddingBottom: '40%' }}>
          <div className="w-full max-w-sm mx-auto">
          {screenState === 'pin-entry' && (
          <>
            {/* User Portal Header */}
            <div className="text-center mb-2">
              <div className="w-10 h-10 bg-gradient-to-br from-primary to-blue-600 rounded-xl flex items-center justify-center mx-auto mb-2">
                <i className="fas fa-mobile-alt text-white text-sm"></i>
              </div>
              <h2 className="text-lg font-bold text-gray-900 mb-1">Connect to Support</h2>
              <p className="text-gray-600 text-xs">Enter the PIN provided by your support technician</p>
            </div>

            {/* PIN Entry Interface */}
            <div className="space-y-2">
              <Card>
                <CardContent className="p-3">
                  <div className="mb-3">
                    <label className="block text-xs font-medium text-gray-700 mb-2">Session PIN</label>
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
              <div className="bg-gray-50 rounded-lg p-2">
                <h3 className="font-medium text-gray-900 mb-1 text-xs">Need Help?</h3>
                <div className="space-y-1 text-xs text-gray-600">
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

        {screenState === 'session-complete' && (
          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 text-center">
                <div className="w-16 h-16 bg-green-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <i className="fas fa-check text-green-500 text-2xl"></i>
                </div>
                <CardTitle className="mb-2">Session Complete</CardTitle>
                <p className="text-gray-600 mb-6">
                  Your support session has ended. Thank you for using AugVue!
                </p>
                
                <Button onClick={handleStartNewSession} className="w-full">
                  Start New Session
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
          </div>
        </div>
      )}

      {/* Active Session - Full-Screen Camera Experience */}
      {screenState === 'active-session' && localStream && (
        <div className="fixed inset-0 bg-black z-50">
                {/* Video Stream - Full Viewport */}
                <div className="relative w-full h-full">
                  <video 
                    ref={(video) => {
                      if (video && localStream && video.srcObject !== localStream) {
                        console.log('🎥 User: Setting video srcObject:', localStream);
                        video.srcObject = localStream;
                        
                        // Store video reference globally for freeze control
                        (window as any).userVideoElement = video;
                        
                        // Add event listeners to debug video loading
                        video.onloadedmetadata = () => {
                          console.log('🎥 User: Video metadata loaded');
                          console.log('🎥 User: Video dimensions:', video.videoWidth, 'x', video.videoHeight);
                        };
                        
                        video.oncanplay = () => {
                          console.log('🎥 User: Video can play');
                          video.play().catch(e => console.error('Video play failed:', e));
                        };
                        
                        video.onerror = (e) => {
                          console.error('🎥 User: Video error:', e);
                        };
                      }
                    }}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full bg-black"
                    style={{
                      objectFit: 'cover', // Fill entire screen like native camera apps
                      objectPosition: 'center',
                      width: '100%',
                      height: '100%'
                    }}
                  />
                  
                  {/* Annotation overlay - agent annotations appear here */}
                  <div className="absolute inset-0 pointer-events-none">
                    <canvas 
                      className="w-full h-full"
                      style={{ 
                        zIndex: 10,
                        position: 'absolute',
                        top: 0,
                        left: 0
                      }}
                      ref={(canvas) => {
                        if (canvas) {
                          // Set canvas to EXACT same dimensions as agent for perfect 1:1 coordinate mapping
                          canvas.width = 180;
                          canvas.height = 320;
                          
                          console.log('User: Setting canvas to exact agent dimensions for 1:1 mapping');
                          console.log('User: Canvas size set to:', canvas.width, 'x', canvas.height);
                          console.log('User: Agent canvas: 180x320 (portrait)');
                          console.log('User: Coordinate mapping: 1:1 (no scaling required)');
                          
                          // Store canvas reference for coordinate mapping
                          (window as any).userCanvasElement = canvas;
                          
                          // Global clear function
                          (window as any).clearAnnotations = () => {
                            console.log('User: Clearing all annotations');
                            const ctx = canvas.getContext('2d');
                            if (ctx) {
                              ctx.clearRect(0, 0, canvas.width, canvas.height);
                            }
                          };
                          
                          // Set up annotation processing function now that canvas is ready
                          const processAnnotation = (data: any) => {
                            console.log('🔥 USER: ===== PROCESSING ANNOTATION =====');
                            console.log('🔥 USER: Data:', JSON.stringify(data, null, 2));
                            
                            const ctx = canvas.getContext('2d');
                            if (!ctx) {
                              console.error('🚨 USER: No canvas context available!');
                              return;
                            }
                            
                            // Handle clear
                            if (data.type === 'clear') {
                              console.log('🔥 USER: Clearing canvas');
                              ctx.clearRect(0, 0, canvas.width, canvas.height);
                              return;
                            }
                            
                            // Handle freeze/unfreeze
                            if (data.type === 'freeze') {
                              setIsFrozen(true);
                              const video = (window as any).userVideoElement;
                              if (video) video.pause();
                              return;
                            } else if (data.type === 'unfreeze') {
                              setIsFrozen(false);
                              const video = (window as any).userVideoElement;
                              if (video && video.paused) video.play();
                              return;
                            }
                            
                            // Get scaling factors - canvas size vs agent video size
                            const rect = canvas.getBoundingClientRect();
                            const scaleX = rect.width / 180;
                            const scaleY = rect.height / 320;
                            
                            console.log('🔢 USER: Canvas size:', rect.width, 'x', rect.height);
                            console.log('🔢 USER: Scale factors X:', scaleX.toFixed(3), 'Y:', scaleY.toFixed(3));
                            
                            // Draw annotation based on type
                            if (data.type === 'circle' && data.center && data.radius) {
                              const centerX = data.center.x * scaleX;
                              const centerY = data.center.y * scaleY;
                              const radius = data.radius * Math.min(scaleX, scaleY);
                              
                              console.log('🔵 USER: Drawing circle at', centerX.toFixed(1), centerY.toFixed(1), 'radius', radius.toFixed(1));
                              
                              ctx.strokeStyle = data.color || '#EF4444';
                              ctx.lineWidth = (data.size || 3) * Math.min(scaleX, scaleY);
                              ctx.beginPath();
                              ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
                              ctx.stroke();
                              
                            } else if (data.type === 'pen' && data.points && data.points.length > 0) {
                              console.log('✏️ USER: Drawing pen with', data.points.length, 'points');
                              
                              ctx.strokeStyle = data.color || '#EF4444';
                              ctx.lineWidth = (data.size || 3) * Math.min(scaleX, scaleY);
                              ctx.lineCap = 'round';
                              ctx.lineJoin = 'round';
                              ctx.beginPath();
                              
                              data.points.forEach((point: any, i: number) => {
                                const x = point.x * scaleX;
                                const y = point.y * scaleY;
                                if (i === 0) ctx.moveTo(x, y);
                                else ctx.lineTo(x, y);
                              });
                              ctx.stroke();
                              
                            } else if (data.type === 'square' && data.startPoint) {
                              const startX = data.startPoint.x * scaleX;
                              const startY = data.startPoint.y * scaleY;
                              const width = (data.width || 0) * scaleX;
                              const height = (data.height || 0) * scaleY;
                              
                              console.log('🔲 USER: Drawing square at', startX.toFixed(1), startY.toFixed(1), 'size', width.toFixed(1), 'x', height.toFixed(1));
                              
                              ctx.strokeStyle = data.color || '#EF4444';
                              ctx.lineWidth = (data.size || 3) * Math.min(scaleX, scaleY);
                              ctx.beginPath();
                              ctx.rect(startX, startY, width, height);
                              ctx.stroke();
                            }
                          };
                          
                          // Make processing function globally available
                          (window as any).processAnnotation = processAnnotation;
                          console.log('🔗 USER: Annotation processing function ready');
                          
                          // Process any pending annotations
                          if ((window as any).pendingAnnotations && (window as any).pendingAnnotations.length > 0) {
                            console.log('🔗 USER: Processing', (window as any).pendingAnnotations.length, 'pending annotations');
                            (window as any).pendingAnnotations.forEach((annotation: any) => {
                              processAnnotation(annotation);
                            });
                            (window as any).pendingAnnotations = []; // Clear processed annotations
                          }
                          
                          (window as any).drawAnnotation = (data: any) => {
                            console.log('🎯 USER: ===== ANNOTATION RECEIVED =====');
                            console.log('🎯 USER: Annotation type:', data.type);
                            console.log('🎯 USER: Canvas actual size:', canvas.width, 'x', canvas.height);
                            console.log('🎯 USER: Full annotation data:', JSON.stringify(data, null, 2));
                            
                            const ctx = canvas.getContext('2d');
                            if (!ctx) {
                              console.error('User: No canvas context available');
                              return;
                            }
                            
                            if (data.type === 'clear') {
                              console.log('User: Clearing canvas from annotation data');
                              ctx.clearRect(0, 0, canvas.width, canvas.height);
                              return;
                            }
                            
                            // DEBUG: Let's trace the exact coordinate mapping issue
                            console.log('🔢 USER: ===== COORDINATE DEBUG =====');
                            
                            // Get the actual display dimensions 
                            const rect = canvas.getBoundingClientRect();
                            console.log('🔢 USER: Canvas internal:', canvas.width, 'x', canvas.height);
                            console.log('🔢 USER: Canvas display:', rect.width, 'x', rect.height);
                            console.log('🔢 USER: Agent reports: 180x320');
                            console.log('🔢 USER: Annotation data:', data);
                            
                            // Try the ORIGINAL approach that briefly worked
                            // During the error state, maybe the agent was using different dimensions
                            // Let's scale to the display dimensions like the original code
                            const scaleX = rect.width / 180;
                            const scaleY = rect.height / 320;
                            const offsetX = 0;
                            const offsetY = 0;
                            
                            console.log('🔢 USER: Using display scaling - X:', scaleX.toFixed(3), 'Y:', scaleY.toFixed(3));
                            
                            // Draw annotations from agent with scaling
                            ctx.strokeStyle = data.color || '#ff0000';
                            ctx.lineWidth = (data.size || 3) * Math.min(scaleX, scaleY);
                            ctx.lineCap = 'round';
                            ctx.lineJoin = 'round';
                            
                            // Handle different annotation types
                            if ((data.type === 'pen' || data.type === 'highlighter') && data.points) {
                              // Use calculated scale and offset values
                              ctx.beginPath();
                              data.points.forEach((point: any, i: number) => {
                                const x = point.x * scaleX + offsetX;
                                const y = point.y * scaleY + offsetY;
                                if (i === 0) ctx.moveTo(x, y);
                                else ctx.lineTo(x, y);
                              });
                              ctx.stroke();
                              console.log('User: Drew pen/highlighter with', data.points.length, 'points');
                            } else if (data.type === 'circle' && data.center && data.radius) {
                              console.log('🔴 USER: Drawing circle at', data.center, 'with radius', data.radius);
                              // Map coordinates using field of view calculation
                              const centerX = data.center.x * scaleX + offsetX;
                              const centerY = data.center.y * scaleY + offsetY;
                              
                              // Use uniform scaling for radius to maintain perfect circle shape
                              const radius = data.radius * Math.min(scaleX, scaleY);
                              
                              ctx.beginPath();
                              ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
                              ctx.stroke();
                              console.log('⭕ USER: ===== DRAWING CIRCLE =====');
                              console.log('⭕ USER: Agent circle: center(' + data.center.x.toFixed(1) + ',' + data.center.y.toFixed(1) + ') radius=' + data.radius.toFixed(1));
                              console.log('⭕ USER: User circle: center(' + centerX.toFixed(1) + ',' + centerY.toFixed(1) + ') radius=' + radius.toFixed(1));
                              console.log('⭕ USER: Transform: ' + data.center.x.toFixed(1) + '*' + scaleX.toFixed(3) + '=' + centerX.toFixed(1));
                              console.log('⭕ USER: ✅ CIRCLE DRAWN ON CANVAS');
                            } else if (data.type === 'square' && data.startPoint && data.width && data.height) {
                              const startX = data.startPoint.x * scaleX + offsetX;
                              const startY = data.startPoint.y * scaleY + offsetY;
                              const width = data.width * scaleX;
                              const height = data.height * scaleY;
                              ctx.beginPath();
                              ctx.rect(startX, startY, width, height);
                              ctx.stroke();
                              console.log('User: Drew rectangle at', startX, startY, 'size', width, 'x', height);
                            } else if (data.type === 'arrow' && data.startPoint && data.endPoint) {
                              const startX = data.startPoint.x * scaleX + offsetX;
                              const startY = data.startPoint.y * scaleY + offsetY;
                              const endX = data.endPoint.x * scaleX + offsetX;
                              const endY = data.endPoint.y * scaleY + offsetY;
                              
                              // Draw arrow line
                              ctx.beginPath();
                              ctx.moveTo(startX, startY);
                              ctx.lineTo(endX, endY);
                              ctx.stroke();
                              
                              // Draw arrowhead
                              const angle = Math.atan2(endY - startY, endX - startX);
                              const headLength = 20 * Math.min(scaleX, scaleY);
                              
                              ctx.beginPath();
                              ctx.moveTo(endX, endY);
                              ctx.lineTo(endX - headLength * Math.cos(angle - Math.PI / 6), endY - headLength * Math.sin(angle - Math.PI / 6));
                              ctx.moveTo(endX, endY);
                              ctx.lineTo(endX - headLength * Math.cos(angle + Math.PI / 6), endY - headLength * Math.sin(angle + Math.PI / 6));
                              ctx.stroke();
                              console.log('User: Drew arrow from', startX, startY, 'to', endX, endY);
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
                      
                      {/* Audio Control & Camera Switch & Connection Status */}
                      <div className="flex items-center space-x-2">
                        {/* Camera Switch Button */}
                        {availableCameras.length > 1 && (
                          <Button 
                            onClick={switchCamera}
                            variant="secondary" 
                            size="sm"
                            className="bg-blue-500/20 text-white border-blue-500/30 hover:bg-blue-500/30"
                            data-testid="button-camera-switch"
                          >
                            <i className="fas fa-sync-alt mr-2"></i>
                            {currentCamera === 'front' ? 'Back' : 'Front'}
                          </Button>
                        )}
                        
                        {/* Audio Mute/Unmute Button */}
                        <Button 
                          onClick={toggleAudioMute}
                          variant="secondary" 
                          size="sm"
                          className={`${isAudioMuted ? 'bg-red-500/20 text-white border-red-500/30 hover:bg-red-500/30' : 'bg-green-500/20 text-white border-green-500/30 hover:bg-green-500/30'}`}
                          data-testid="button-audio-toggle"
                        >
                          <i className={`fas ${isAudioMuted ? 'fa-microphone-slash' : 'fa-microphone'} mr-2`}></i>
                          {isAudioMuted ? 'Unmute' : 'Mute'}
                        </Button>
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
                  
                  {/* Frozen Screen Overlay */}
                  {isFrozen && (
                    <div className="absolute top-4 right-4 z-30 bg-black/70 backdrop-blur-sm rounded-lg px-3 py-2">
                      <div className="flex items-center space-x-2 text-white text-sm">
                        <div className="text-lg">❄️</div>
                        <span className="font-medium">Screen Frozen</span>
                      </div>
                    </div>
                  )}
                </div>
        </div>
      )}

      {/* Loading State for Active Session */}
      {screenState === 'active-session' && !localStream && (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-sm">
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
        </div>
      )}
    </div>
  );
}