import { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { useWebSocket } from '@/hooks/use-websocket';
import { useWebRTC } from '@/hooks/use-webrtc';
import { VideoStream } from '@/components/video-stream';
import { AnnotationCanvas } from '@/components/annotation-canvas';
import { PinInput } from '@/components/pin-input';
import { apiRequest } from '@/lib/queryClient';
import type { Session } from '@shared/schema';

type UserScreenState = 'pin-entry' | 'camera-permission' | 'active-session' | 'session-complete';

export default function UserPortal() {
  // Always start fresh - clear any stale state
  const [screenState, setScreenState] = useState<UserScreenState>('pin-entry');
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [sessionTimer, setSessionTimer] = useState('00:00');
  const [isScreenFrozen, setIsScreenFrozen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  
  // Force reset to pin-entry on mount
  useEffect(() => {
    console.log('UserPortal: Force resetting to pin-entry state');
    setScreenState('pin-entry');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
    setSessionTimer('00:00');
    setIsScreenFrozen(false);
  }, []);
  
  const { toast } = useToast();

  // WebSocket connection
  const { isConnected, connect, sendMessage } = useWebSocket({
    onMessage: (message) => {
      switch (message.type) {
        case 'session-state':
          setCurrentSession(message.session);
          break;
        
        case 'screen-frozen':
          setIsScreenFrozen(message.frozen);
          break;
        
        case 'annotation':
          // Draw annotation on canvas
          if ((window as any).drawAnnotation) {
            (window as any).drawAnnotation(message.data);
          }
          break;
        
        case 'clear-annotations':
          // Clear annotations canvas
          if ((window as any).drawAnnotation) {
            (window as any).drawAnnotation({ type: 'clear', color: '', size: 0 });
          }
          break;
        
        case 'session-ended':
          setScreenState('session-complete');
          setConnectionStatus('disconnected');
          stopWebRTC();
          break;
        
        case 'session-expired':
          toast({
            title: 'Session Expired',
            description: 'Your session has expired. Please request a new PIN.',
            variant: 'destructive'
          });
          setScreenState('pin-entry');
          break;
        
        case 'webrtc-signal':
          if (message.from === 'admin') {
            handleWebSocketMessage(message);
          }
          break;
      }
    }
  });

  // WebRTC connection
  const { localStream, remoteStream, connectionState, startLocalVideo, createOffer, closeConnection, handleWebSocketMessage } = useWebRTC({
    sessionId: currentSession?.id || '',
    role: 'user',
    onConnectionStateChange: (state) => {
      console.log('WebRTC connection state:', state);
      if (state === 'connected') {
        setConnectionStatus('connected');
      } else if (state === 'failed' || state === 'disconnected') {
        setConnectionStatus('disconnected');
      }
    },
    sendMessage
  });

  // Validate PIN mutation
  const validatePinMutation = useMutation({
    mutationFn: async (pin: string) => {
      const response = await apiRequest('POST', '/api/sessions/validate-pin', { pin });
      return response.json();
    },
    onSuccess: (session: Session) => {
      console.log('User: PIN validated, joining session...', session.id);
      setCurrentSession(session);
      
      // Join session via WebSocket
      sendMessage({
        type: 'join-session',
        sessionId: session.id,
        role: 'user',
        userId: 'user-' + Date.now()
      });
      
      console.log('User: Setting screen state to camera-permission');
      setScreenState('camera-permission');
      
      // Connect to WebSocket if not already connected
      if (!isConnected) {
        connect();
      }
    },
    onError: (error: any) => {
      toast({
        title: 'Invalid PIN',
        description: error.message || 'Please check the PIN and try again.',
        variant: 'destructive'
      });
    }
  });

  // Connect WebSocket on component mount
  useEffect(() => {
    console.log('User: Connecting WebSocket...');
    connect();
  }, []);

  // Session timer effect
  useEffect(() => {
    if (!currentSession || screenState !== 'active-session') return;

    const startTime = currentSession.connectedAt ? new Date(currentSession.connectedAt) : new Date();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime.getTime();
      const minutes = Math.floor(elapsed / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);
      setSessionTimer(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [currentSession, screenState]);

  const handlePinComplete = (pin: string) => {
    validatePinMutation.mutate(pin);
  };

  const handleCameraPermission = async () => {
    console.log('handleCameraPermission called');
    try {
      setConnectionStatus('connecting');
      console.log('Connection status set to connecting');
      
      toast({
        title: 'Requesting Camera Access',
        description: 'Please allow camera permissions when prompted.'
      });
      console.log('Toast shown');
      
      console.log('=== Camera Access Debug ===');
      console.log('Navigator mediaDevices supported:', !!navigator.mediaDevices);
      console.log('getUserMedia supported:', !!navigator.mediaDevices?.getUserMedia);
      console.log('Secure context:', window.isSecureContext);
      console.log('Location protocol:', window.location.protocol);
      
      console.log('Starting local video...');
      const stream = await startLocalVideo();
      console.log('Local video started successfully, stream:', stream);
      console.log('Stream tracks:', stream?.getTracks().map(t => ({
        kind: t.kind,
        label: t.label,
        enabled: t.enabled,
        readyState: t.readyState
      })));
      console.log('Stream active:', stream?.active);
      console.log('Video tracks count:', stream?.getVideoTracks().length);
      
      // Join session via WebSocket
      console.log('Sending join-session message...');
      sendMessage({
        type: 'join-session',
        sessionId: currentSession!.id,
        role: 'user',
        userId: 'user-' + Date.now()
      });
      console.log('Join session message sent');
      
      // Create WebRTC offer to stream video to admin (user also sees locally)
      setTimeout(() => {
        console.log('=== WebRTC Offer Creation Debug ===');
        console.log('Attempting to create WebRTC offer for video streaming...');
        console.log('Stream from startLocalVideo:', !!stream);
        console.log('Local stream state:', !!localStream);
        console.log('SendMessage function exists:', !!sendMessage);
        console.log('WebSocket connected:', isConnected);
        
        // Use the stream directly from startLocalVideo result instead of relying on state
        const streamToUse = stream || localStream;
        
        if (streamToUse) {
          console.log('🎥 DETAILED STREAM ANALYSIS:');
          console.log('Stream ID:', streamToUse.id);
          console.log('Stream Active:', streamToUse.active);
          console.log('Total tracks:', streamToUse.getTracks().length);
          console.log('Video tracks:', streamToUse.getVideoTracks().length);
          console.log('Audio tracks:', streamToUse.getAudioTracks().length);
          
          streamToUse.getTracks().forEach((track, i) => {
            console.log(`Track ${i}:`, {
              kind: track.kind,
              label: track.label,
              enabled: track.enabled,
              readyState: track.readyState,
              muted: track.muted,
              id: track.id
            });
          });
          
          if (streamToUse.getVideoTracks().length === 0) {
            console.error('🚨 CRITICAL: No video tracks found in stream!');
            toast({
              title: 'Camera Error',
              description: 'No video tracks detected. Camera may not be properly initialized.',
              variant: 'destructive'
            });
            return;
          }
          
          console.log('Connection state before offer:', connectionState);
          console.log('🚀 Starting WebRTC offer creation with stream...');
          
          // Ensure stream is added to peer connection before creating offer
          createOffer(streamToUse).then(() => {
            console.log('✅ WebRTC offer creation completed successfully');
          }).catch(error => {
            console.error('❌ Failed to create WebRTC offer:', error);
            toast({
              title: 'Connection Error',
              description: 'Failed to establish video connection with admin.',
              variant: 'destructive'
            });
          });
        } else {
          console.error('❌ No stream available for offer creation');
          toast({
            title: 'Camera Error',
            description: 'Camera stream not available for sharing.',
            variant: 'destructive'
          });
        }
      }, 1000);
      
      setScreenState('active-session');
      setConnectionStatus('connected');
      
      toast({
        title: 'Connected Successfully',
        description: 'You are now connected to the support session.'
      });
    } catch (error: any) {
      console.error('Camera permission error:', error);
      console.error('Error details:', error.name, error.message, error.stack);
      
      let errorMessage = 'Please allow camera access to continue with the session.';
      if (error.message) {
        errorMessage = error.message;
      }
      
      toast({
        title: 'Camera Access Failed',
        description: errorMessage,
        variant: 'destructive'
      });
      setConnectionStatus('disconnected');
    }
  };

  const handleEndSession = () => {
    if (currentSession) {
      sendMessage({
        type: 'end-session'
      });
    }
    
    setScreenState('session-complete');
    stopWebRTC();
  };

  const handleStartNewSession = () => {
    setScreenState('pin-entry');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
  };

  const stopWebRTC = () => {
    closeConnection();
  };



  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-md mx-auto px-4">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-gradient-to-br from-primary to-blue-600 rounded-lg flex items-center justify-center">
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

      <div className="max-w-md mx-auto px-4 py-8">
        {(() => { console.log('User screen state:', screenState); return null; })()}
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
            {(() => { console.log('Rendering camera permission screen now'); return null; })()}
            <Card>
              <CardContent className="p-6 text-center">
                <div className="w-16 h-16 bg-green-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <i className="fas fa-camera text-green-500 text-2xl"></i>
                </div>
                <CardTitle className="mb-2">Camera Access Required</CardTitle>
                <p className="text-gray-600 mb-6">
                  We need access to your camera to show the support technician what you're seeing
                </p>
                
                <Button onClick={() => {
                  console.log('Camera permission button clicked!');
                  handleCameraPermission();
                }} className="w-full mb-3">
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
          <div className="space-y-6">
            {/* Session Status */}
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <span className="text-sm font-medium text-gray-900">Connected to Support</span>
                  </div>
                  <span className="text-sm text-gray-500">{sessionTimer}</span>
                </div>
                <p className="text-sm text-gray-600">Your camera is active. You can see your feed below, and your technician can see it remotely.</p>
              </CardContent>
            </Card>
            
            {/* Camera Preview */}
            <div className="relative">
              <VideoStream
                stream={localStream}
                isLocal={true}
                isFrozen={isScreenFrozen}
                className="aspect-video rounded-2xl"
              />
              
              {/* Annotation Display Layer */}
              <AnnotationCanvas
                width={1920}
                height={1080}
                isAdmin={false}
                className="absolute top-0 left-0 w-full h-full rounded-2xl"
              />
            </div>
            
            {/* Instructions Panel */}
            <Card>
              <CardContent className="p-4">
                <h3 className="font-medium text-gray-900 mb-3 flex items-center">
                  <i className="fas fa-lightbulb text-yellow-500 mr-2"></i>
                  Instructions
                </h3>
                <div className="text-sm text-gray-600">
                  <p>Your support technician will guide you through the troubleshooting process. Follow the visual instructions that appear on your screen.</p>
                </div>
              </CardContent>
            </Card>
            
            {/* Session Actions */}
            <div className="flex space-x-3">
              <Button variant="outline" className="flex-1">
                <i className="fas fa-microphone-slash mr-2"></i>
                Mute
              </Button>
              <Button variant="destructive" onClick={handleEndSession} className="flex-1">
                <i className="fas fa-times mr-2"></i>
                End Session
              </Button>
            </div>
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
                  Thank you for using AugVue. Your session has ended successfully.
                </p>
                
                <div className="space-y-3">
                  <Button onClick={handleStartNewSession} className="w-full">
                    Start New Session
                  </Button>
                  <Button variant="ghost" onClick={() => window.location.reload()} className="w-full">
                    Exit App
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
