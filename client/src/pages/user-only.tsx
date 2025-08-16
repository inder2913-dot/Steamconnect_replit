import { useState, useEffect, useCallback } from 'react';
import { useSocket } from '@/hooks/use-socket';
import { useWebRTC } from '@/hooks/use-webrtc';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PinInput } from '@/components/pin-input';

type ScreenState = 'pin-entry' | 'camera-permission' | 'active-session' | 'session-complete';

interface Session {
  pin: string;
  status: 'active' | 'ended';
  connectedUsers?: number;
}

export default function UserOnlyPortal() {
  const [screenState, setScreenState] = useState<ScreenState>('pin-entry');
  const [enteredPin, setEnteredPin] = useState('');
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  
  const { socket } = useSocket();
  const { localStream, startLocalStream, stopLocalStream, createOffer, createAnswer, addIceCandidate, setRemoteDescription } = useWebRTC();

  // Force reset to pin-entry on component mount for clean user experience
  useEffect(() => {
    console.log('UserOnlyPortal: Force resetting to pin-entry state');
    setScreenState('pin-entry');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
  }, []);

  // WebRTC setup
  useEffect(() => {
    if (!socket) return;

    // Global function for sending ICE candidates (used by WebRTC hook)
    (window as any).sendIceCandidate = (candidate: RTCIceCandidate) => {
      if (currentSession) {
        console.log('Sending ICE candidate to session:', currentSession.pin);
        socket.emit('webrtc-signal', {
          type: 'webrtc-signal',
          data: {
            type: 'ice-candidate',
            candidate
          },
          from: 'user',
          sessionId: currentSession.pin
        });
      }
    };

    // Handle WebRTC signaling via unified approach
    socket.on('webrtc-signal', async (message) => {
      console.log('User: Received WebRTC signal:', message);
      
      try {
        if (message.data.type === 'answer' && message.from === 'admin') {
          console.log('User: Received answer from admin');
          await setRemoteDescription(message.data.answer);
          console.log('✅ Answer processed successfully');
          
        } else if (message.data.type === 'ice-candidate') {
          console.log('User: Received ICE candidate from admin');
          await addIceCandidate(message.data.candidate);
          console.log('✅ ICE candidate processed successfully');
        }
      } catch (error) {
        console.error('Failed to handle WebRTC signal:', error);
      }
    });

    socket.on('session-ended', () => {
      console.log('Session ended by host');
      setScreenState('session-complete');
      setCurrentSession(null);
      setConnectionStatus('disconnected');
      stopLocalStream();
    });

    // Handle annotation events from agent
    socket.on('annotation-draw', (data) => {
      console.log('User: Received annotation from agent:', data);
      // Call the global function set by the canvas component
      if ((window as any).drawAnnotation) {
        (window as any).drawAnnotation(data);
      }
    });

    return () => {
      socket.off('offer');
      socket.off('answer');
      socket.off('ice-candidate');
      socket.off('session-ended');
      socket.off('annotation-draw');
    };
  }, [socket, currentSession, createAnswer, addIceCandidate, stopLocalStream]);

  const [joinError, setJoinError] = useState<string>('');
  const [isJoining, setIsJoining] = useState(false);

  const handlePinComplete = (pin: string) => {
    setEnteredPin(pin);
    setJoinError(''); // Clear any previous errors
  };

  const handleJoinSession = async () => {
    if (!enteredPin || enteredPin.length !== 6) {
      setJoinError('Please enter a valid 6-digit PIN');
      return;
    }

    setIsJoining(true);
    setJoinError('');
    
    try {
      const response = await fetch('/api/join-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: enteredPin })
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Session not found or inactive');
      }
      
      const session = await response.json();
      setCurrentSession(session);
      setConnectionStatus('connecting');
      
      // Join the socket room
      if (socket) {
        socket.emit('join-session', {
          sessionId: enteredPin,
          role: 'guest',
          userId: `user-${Date.now()}`
        });
      }
      
      setScreenState('camera-permission');
    } catch (error: any) {
      console.error('Failed to join session:', error);
      setJoinError(error.message || 'Failed to join session. Please check your PIN and try again.');
    } finally {
      setIsJoining(false);
    }
  };

  const handleCameraPermission = async () => {
    try {
      await startLocalStream();
      setScreenState('active-session');
      setConnectionStatus('connected');
      
      // Start WebRTC connection as the sender (user shares camera to agent)
      if (socket && currentSession) {
        const offer = await createOffer();
        socket.emit('webrtc-signal', {
          type: 'webrtc-signal',
          data: {
            type: 'offer',
            offer
          },
          from: 'user',
          sessionId: currentSession.pin
        });
        console.log('User: Sent WebRTC offer to agent');
      }
    } catch (error) {
      console.error('Camera permission denied:', error);
      // Handle camera permission error
    }
  };

  const handleEndSession = () => {
    setScreenState('session-complete');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
    stopLocalStream();
  };

  const handleStartNewSession = () => {
    setScreenState('pin-entry');
    setEnteredPin('');
    setCurrentSession(null);
    setConnectionStatus('disconnected');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Standard Interface - Only for non-active sessions */}
      {screenState !== 'active-session' && (
        <div className="max-w-md mx-auto pt-8 px-6">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-primary to-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-eye text-white text-2xl"></i>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">AugVue</h1>
            <p className="text-gray-600">Remote Visual Assistance</p>
          </div>

          {screenState === 'pin-entry' && (
            <div className="space-y-6">
              <Card>
                <CardHeader className="text-center pb-4">
                  <CardTitle className="text-xl">Join Support Session</CardTitle>
                  <p className="text-gray-600">Enter the 6-digit PIN provided by your support agent</p>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="w-full flex justify-center">
                    <PinInput 
                      onComplete={handlePinComplete}
                      disabled={isJoining}
                    />
                  </div>
                  
                  {joinError && (
                    <div className="bg-red-50 border border-red-200 p-3 rounded-lg">
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-exclamation-triangle text-red-500"></i>
                        <p className="text-red-700 text-sm">{joinError}</p>
                      </div>
                    </div>
                  )}
                  
                  <Button 
                    onClick={handleJoinSession}
                    disabled={!enteredPin || enteredPin.length !== 6 || isJoining}
                    className="w-full"
                    size="lg"
                  >
                    {isJoining ? (
                      <>
                        <i className="fas fa-spinner fa-spin mr-2"></i>
                        Joining Session...
                      </>
                    ) : (
                      <>
                        <i className="fas fa-sign-in-alt mr-2"></i>
                        Join Session
                      </>
                    )}
                  </Button>
                  
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <div className="flex items-start space-x-3">
                      <i className="fas fa-info-circle text-blue-500 text-lg mt-0.5"></i>
                      <div className="flex-1">
                        <h3 className="font-medium text-blue-900 mb-1">What happens next?</h3>
                        <ul className="text-sm text-blue-800 space-y-1">
                          <li>• Request camera access</li>
                          <li>• Connect to support agent</li>
                          <li>• Share your camera view</li>
                          <li>• Receive real-time guidance</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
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
      )}

      {/* Active Session - Full-Screen Camera Experience */}
      {screenState === 'active-session' && localStream && (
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
              className="w-full h-full object-contain bg-black"
              style={{
                transform: 'scaleX(-1)', // Mirror like front camera
                objectPosition: 'center',
                maxWidth: '100vw',
                maxHeight: '100vh'
              }}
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
      )}

      {/* Loading State for Active Session */}
      {screenState === 'active-session' && !localStream && (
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
    </div>
  );
}