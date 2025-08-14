import { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useSocket } from '@/hooks/use-socket';
import { useWebRTC } from '@/hooks/use-webrtc';
import { VideoStream } from '@/components/video-stream';
import { AnnotationCanvas } from '@/components/annotation-canvas';
import { PinInput } from '@/components/pin-input';

type UserScreenState = 'pin-entry' | 'camera-permission' | 'active-session' | 'session-complete';

export default function UserPortal() {
  // Always start fresh - clear any stale state
  const [screenState, setScreenState] = useState<UserScreenState>('pin-entry');
  const [currentSession, setCurrentSession] = useState<any>(null);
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

  // Socket connection for session management
  const { socket, isConnected } = useSocket();

  // Set up socket message handlers
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (message: any) => {
      if (message.type === 'session-ended') {
        setScreenState('session-complete');
        setConnectionStatus('disconnected');
        webrtc.cleanup();
      } else if (message.type === 'annotation' && (window as any).drawAnnotation) {
        (window as any).drawAnnotation(message.data);
      } else if (message.type === 'clear-annotations' && (window as any).drawAnnotation) {
        (window as any).drawAnnotation({ type: 'clear', color: '', size: 0 });
      }
    };

    socket.on('message', handleMessage);
    return () => {
      socket.off('message', handleMessage);
    };
  }, [socket]);

  // WebRTC connection for video streaming
  const webrtc = useWebRTC();

  // Validate PIN mutation
  const validatePinMutation = useMutation({
    mutationFn: async (pin: string) => {
      const response = await fetch('/api/join-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, role: 'guest' })
      });
      if (!response.ok) throw new Error('Invalid PIN');
      return response.json();
    },
    onSuccess: (session) => {
      console.log('User: PIN validated, joining session...', session.pin);
      setCurrentSession(session);
      
      // Join session via Socket
      if (socket) {
        socket.emit('join-session', {
          sessionId: session.pin,
          role: 'guest',
          userId: 'guest-' + Date.now()
        });
      }
      
      console.log('User: Setting screen state to camera-permission');
      setScreenState('camera-permission');
    },
    onError: (error: any) => {
      toast({
        title: 'Invalid PIN',
        description: error.message || 'Please check the PIN and try again.',
        variant: 'destructive'
      });
    }
  });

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
      
      toast({
        title: 'Requesting Camera Access',
        description: 'Please allow camera permissions when prompted.'
      });
      
      console.log('Starting local video...');
      await webrtc.startLocalStream();
      console.log('Local video started successfully');
      
      // Create WebRTC offer to stream video to admin
      setTimeout(async () => {
        console.log('Creating WebRTC offer for video streaming...');
        
        try {
          const offer = await webrtc.createOffer();
          if (socket) {
            socket.emit('offer', { 
              sessionId: currentSession!.pin, 
              offer, 
              role: 'guest' 
            });
          }
          console.log('WebRTC offer creation completed successfully');
        } catch (error) {
          console.error('Failed to create WebRTC offer:', error);
          toast({
            title: 'Connection Error',
            description: 'Failed to establish video connection with admin.',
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
    if (currentSession && socket) {
      socket.emit('end-session', {
        sessionId: currentSession.pin
      });
    }
    
    setScreenState('session-complete');
    webrtc.cleanup();
  };

  const handleStartNewSession = () => {
    setScreenState('pin-entry');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-md mx-auto px-4">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-gradient-to-br from-primary to-blue-600 rounded-lg flex items-center justify-center">
                📱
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
        {screenState === 'pin-entry' && (
          <>
            {/* User Portal Header */}
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-gradient-to-br from-primary to-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                📱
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
                      data-testid="session-pin-input"
                    />
                  </div>
                  
                  {validatePinMutation.isPending && (
                    <div className="text-center">
                      <div className="inline-flex items-center px-4 py-2 bg-yellow-50 text-yellow-800 rounded-lg">
                        ⏳ Connecting to session...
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
                    <span className="text-primary mt-0.5">ℹ️</span>
                    <p>Ask your support technician for a 6-digit PIN</p>
                  </div>
                  <div className="flex items-start space-x-2">
                    <span className="text-primary mt-0.5">⏰</span>
                    <p>PINs expire after 10 minutes for security</p>
                  </div>
                  <div className="flex items-start space-x-2">
                    <span className="text-primary mt-0.5">🛡️</span>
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
                  📹
                </div>
                <CardTitle className="mb-2">Camera Access Required</CardTitle>
                <p className="text-gray-600 mb-6">
                  We need access to your camera to show the support technician what you're seeing
                </p>
                
                <Button 
                  onClick={handleCameraPermission} 
                  className="w-full mb-3"
                  data-testid="allow-camera-button"
                >
                  📹 Allow Camera Access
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
            {/* Session Info */}
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="font-medium">Live Support Session</span>
                  </div>
                  <Badge variant="outline">{sessionTimer}</Badge>
                </div>
              </CardContent>
            </Card>

            {/* Video Display */}
            <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
              <VideoStream
                stream={webrtc.localStream}
                isLocal={true}
                isFrozen={isScreenFrozen}
                className="w-full h-full"
              />
              
              {/* Annotation overlay for user (read-only) */}
              <AnnotationCanvas
                width={640}
                height={360}
                isAdmin={false}
                className="absolute top-0 left-0"
              />
            </div>

            {/* Session Controls */}
            <div className="flex space-x-3">
              <Button 
                variant="destructive" 
                onClick={handleEndSession}
                className="flex-1"
                data-testid="end-session-button"
              >
                📞 End Session
              </Button>
            </div>

            {/* Instructions */}
            <div className="bg-blue-50 rounded-lg p-4">
              <h3 className="font-medium text-blue-900 mb-2">Session Active</h3>
              <p className="text-sm text-blue-800">
                Your support technician can now see your camera feed and may add annotations to help guide you.
              </p>
            </div>
          </div>
        )}

        {screenState === 'session-complete' && (
          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 text-center">
                <div className="w-16 h-16 bg-green-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  ✅
                </div>
                <CardTitle className="mb-2">Session Complete</CardTitle>
                <p className="text-gray-600 mb-6">
                  Your support session has ended. Thank you for using AugVue!
                </p>
                
                <Button 
                  onClick={handleStartNewSession} 
                  className="w-full"
                  data-testid="start-new-session-button"
                >
                  🔄 Start New Session
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}