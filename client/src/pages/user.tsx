import { useState, useEffect, useRef } from 'react';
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
import { VideoAnnotationCanvas } from '@/components/video-annotation-canvas';
import { AnnotationData } from '@/components/annotation-canvas';
import { ThemeToggle } from '@/components/ThemeToggle';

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
  const [annotations, setAnnotations] = useState<AnnotationData[]>([]);
  
  // Video element reference for coordinate transformations
  const videoRef = useRef<HTMLVideoElement>(null);
  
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

    console.log('🔵 USER: Setting up socket event listeners');
    console.log('🔵 USER: Socket ID:', socket.id);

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
        setAnnotations([]);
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
      // Clear the annotations state
      setAnnotations([]);
      // Clear the user's canvas immediately
      if ((window as any).clearAnnotations) {
        (window as any).clearAnnotations();
        console.log('User: Canvas cleared via clear-annotations');
      }
    });

    // Handle session ended by agent
    socket.on('session-ended', () => {
      console.log('User: ✅ SESSION-ENDED EVENT RECEIVED - Agent terminated session');
      
      // Stop local camera stream if active
      if (localStream) {
        console.log('User: Stopping camera due to agent session end');
        const tracks = localStream.getTracks();
        tracks.forEach(track => {
          track.stop();
          console.log(`User: Stopped ${track.kind} track`);
        });
      }
      
      // Also call the WebRTC cleanup
      cleanup();
      
      // Force leave the session socket room if we're still in one
      if (currentSession && socket) {
        console.log('User: Leaving session room due to agent termination');
        socket.emit('leave-session', { sessionId: currentSession.pin });
      }
      
      // Reset all state to initial values
      setCurrentSession(null);
      setConnectionStatus('disconnected');
      setScreenState('pin-entry');
      setSessionTimer('00:00');
      setAnnotations([]);
      setIsFrozen(false);
      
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
      
      // Get the video element first
      const video = (window as any).userVideoElement;
      
      // Pause video and clear srcObject before switching to prevent play() interruption
      if (video) {
        video.pause();
        video.srcObject = null;
        // Wait a bit for the old stream to clear
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      // Use WebRTC hook's switchCamera function
      await webrtcSwitchCamera(newCamera);
      
      // Update video element with new stream
      if (video && localStream) {
        try {
          video.srcObject = localStream;
          // Set muted to avoid audio feedback
          video.muted = true;
          // Use a promise-based play approach with error handling
          await video.play().catch((playError: any) => {
            // Ignore the specific "interrupted by load request" error since it's expected during switching
            if (!playError.message.includes('interrupted by a new load request')) {
              console.warn('Video play warning (non-critical):', playError.message);
            }
          });
        } catch (videoError: any) {
          console.warn('Video setup warning:', videoError.message);
          // Don't throw error for video setup issues - camera still switched
        }
      }
      
      setCurrentCamera(newCamera);
      
      toast({
        title: 'Camera Switched',
        description: `Now using ${newCamera} camera`
      });
      
    } catch (error: any) {
      console.error('Error switching camera:', error);
      // Only show error toast for actual camera switching failures, not video play interruptions
      if (!error.message.includes('interrupted by a new load request')) {
        toast({
          title: 'Camera Switch Failed',
          description: error.message || 'Could not switch camera. Make sure your device has multiple cameras.',
          variant: 'destructive'
        });
      }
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
      
      // Sync audio state with current mute setting (starts muted by default)
      if (localStream) {
        const audioTrack = localStream.getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.enabled = !isAudioMuted;
          console.log('🎙️ User: Audio track set to', audioTrack.enabled ? 'enabled' : 'disabled');
        }
      }
      
      // Join session via Socket
      if (socket && currentSession) {
        console.log('User: Joining socket session as guest with PIN:', currentSession.pin);
        
        // Set up annotation listener BEFORE joining the session
        const handleAnnotationDraw = (data: any) => {
          console.log('User: ===== SESSION ANNOTATION RECEIVED =====');
          console.log('User: Annotation data:', JSON.stringify(data, null, 2));
          
          // Handle different annotation types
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
          } else if (data.type === 'clear') {
            setAnnotations([]);
            return;
          }
          
          // Update or add annotation to state (enhanced VideoAnnotationCanvas will handle rendering)
          console.log('User: Processing annotation for enhanced rendering');
          const annotationData: AnnotationData = {
            ...data,
            id: data.id || `user-annotation-${Date.now()}`
          };
          
          setAnnotations(prev => {
            // Check if annotation with this ID already exists (for moves/updates)
            const existingIndex = prev.findIndex(ann => ann.id === annotationData.id);
            
            if (existingIndex !== -1) {
              // Update existing annotation
              console.log('User: Updating existing annotation:', annotationData.id);
              const updated = [...prev];
              updated[existingIndex] = annotationData;
              return updated;
            } else {
              // Add new annotation
              console.log('User: Adding new annotation:', annotationData.id);
              return [...prev, annotationData];
            }
          });
        };
        
        // Remove global debug listener to avoid conflicts
        socket.off('annotation-draw');
        
        // Add session-specific listener
        socket.on('annotation-draw', handleAnnotationDraw);
        console.log('User: Added session annotation listener, removed debug listener');
        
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
    <div className="h-screen bg-background flex flex-col overflow-hidden overscroll-none">

      {/* Clean header - for non-active sessions */}
      {screenState !== 'active-session' && (
        <div className="bg-white dark:bg-card flex-shrink-0 px-4 py-3 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 hexaware-gradient rounded-xl flex items-center justify-center shadow-sm">
                <i className="fas fa-eye text-white text-lg"></i>
              </div>
              <div>
                <h1 className="hexaware-logo-text text-2xl text-foreground">AugVue</h1>
                <p className="hexaware-subtitle text-xs">A Hexaware Product</p>
              </div>
            </div>
            <ThemeToggle />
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
            <div className="text-center mb-4">
              <div className="w-12 h-12 hexaware-gradient rounded-xl flex items-center justify-center mx-auto mb-3 shadow-sm">
                <i className="fas fa-mobile-alt text-white text-lg"></i>
              </div>
              <h2 className="hexaware-hero-text text-xl mb-2">Connect to Support</h2>
              <p className="hexaware-subtitle text-sm">Enter the PIN provided by your support technician</p>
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
                      // Set the videoRef for coordinate transformations
                      if (videoRef.current !== video) {
                        (videoRef as any).current = video;
                      }
                      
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
                  
                  {/* Enhanced annotation overlay with proper coordinate transformations */}
                  <VideoAnnotationCanvas
                    videoRef={videoRef}
                    annotations={annotations}
                    className="z-10"
                  />
                  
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