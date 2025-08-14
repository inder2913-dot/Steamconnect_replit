import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { PinInput } from '@/components/pin-input';
import { io, Socket } from 'socket.io-client';

export default function UserPortal() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [screenState, setScreenState] = useState<'pin-entry' | 'camera-permission' | 'active-session' | 'session-complete'>('pin-entry');
  const [pin, setPin] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [sessionTimer, setSessionTimer] = useState('00:00');

  console.log('UserPortal: Force resetting to pin-entry state');

  // Initialize socket connection
  useEffect(() => {
    const socketConnection = io();
    
    socketConnection.on('connect', () => {
      console.log('Connected to server');
      setConnectionStatus('connected');
    });

    socketConnection.on('disconnect', () => {
      console.log('Disconnected from server');
      setConnectionStatus('disconnected');
    });

    // Socket handlers for WebRTC signaling
    socketConnection.on('offer', async (offer) => {
      console.log('User received offer from agent');
      if (peerConnection) {
        await peerConnection.setRemoteDescription(offer);
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        socketConnection.emit('answer', answer);
        console.log('User sent answer to agent');
      }
    });

    socketConnection.on('ice-candidate', async (candidate) => {
      if (peerConnection) {
        await peerConnection.addIceCandidate(candidate);
        console.log('User added ICE candidate');
      }
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, [peerConnection]);

  // Create peer connection
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', event.candidate);
        console.log('User sent ICE candidate');
      }
    };

    pc.ontrack = (event) => {
      console.log('User received remote stream (agent view)');
      const stream = event.streams[0];
      setRemoteStream(stream);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('User connection state:', pc.connectionState);
    };

    return pc;
  };

  // Start local video stream
  const startLocalVideo = async () => {
    try {
      // Try basic constraints first for mobile compatibility
      let stream;
      try {
        // Try with full constraints first
        stream = await navigator.mediaDevices.getUserMedia({
          video: { 
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 720, max: 1080 },
            frameRate: { ideal: 30, max: 60 },
            facingMode: 'user'
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
      } catch (err) {
        console.log('Full constraints failed, trying basic constraints:', err);
        // Fallback to basic constraints
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: true
        });
      }

      setLocalStream(stream);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        
        // Debug stream info
        console.log('Stream set to video element:', stream);
        console.log('Stream tracks:', stream.getTracks());
        console.log('Video tracks:', stream.getVideoTracks());
        console.log('Audio tracks:', stream.getAudioTracks());
        
        // Force video to play on mobile with multiple attempts
        const playVideo = async () => {
          try {
            await localVideoRef.current?.play();
            console.log('Local video playing successfully');
          } catch (error) {
            console.error('Error playing local video:', error);
            // Try again after ensuring video is ready
            setTimeout(async () => {
              if (localVideoRef.current && localVideoRef.current.readyState >= 2) {
                try {
                  await localVideoRef.current.play();
                  console.log('Video playing on retry');
                } catch (retryError) {
                  console.error('Retry failed:', retryError);
                }
              }
            }, 200);
          }
        };
        
        // Wait for video to be ready
        if (localVideoRef.current.readyState >= 2) {
          playVideo();
        } else {
          localVideoRef.current.addEventListener('loadeddata', playVideo, { once: true });
        }
      }

      // Create peer connection and add stream
      const pc = createPeerConnection();
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });
      setPeerConnection(pc);

      // Create and send offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      
      if (socket) {
        socket.emit('offer', offer);
        console.log('User sent offer to agent');
      }

      setScreenState('active-session');
    } catch (error) {
      console.error('Error starting video:', error);
      
      // More specific error handling for mobile
      if (error.name === 'NotAllowedError') {
        alert('Camera access denied. Please allow camera access in your browser settings and try again.');
      } else if (error.name === 'NotFoundError') {
        alert('No camera found. Please ensure your device has a camera and try again.');
      } else if (error.name === 'NotReadableError') {
        alert('Camera is already in use by another application. Please close other apps and try again.');
      } else {
        alert('Error accessing camera. Please refresh the page and try again.');
      }
    }
  };

  const handlePinSubmit = async () => {
    if (pin.length !== 6) {
      alert('Please enter a 6-digit PIN');
      return;
    }

    try {
      // Join session with PIN
      const response = await fetch('/api/join-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, role: 'guest' })
      });

      if (response.ok) {
        if (socket) {
          socket.emit('join-session', {
            sessionId: pin,
            role: 'guest',
            userId: `guest-${Date.now()}`
          });
        }
        setScreenState('camera-permission');
      } else {
        alert('Invalid PIN. Please check and try again.');
      }
    } catch (error) {
      console.error('Error joining session:', error);
      alert('Error joining session. Please try again.');
    }
  };

  const handleEndSession = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }
    if (peerConnection) {
      peerConnection.close();
      setPeerConnection(null);
    }
    setScreenState('session-complete');
  };

  // Session timer
  useEffect(() => {
    if (screenState === 'active-session') {
      const startTime = Date.now();
      const interval = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const minutes = Math.floor(elapsed / 60000);
        const seconds = Math.floor((elapsed % 60000) / 1000);
        setSessionTimer(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [screenState]);

  if (screenState === 'pin-entry') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-primary to-blue-600 rounded-full mx-auto mb-4 flex items-center justify-center">
              🎯
            </div>
            <CardTitle className="text-2xl font-bold">AugVue Assist</CardTitle>
            <p className="text-gray-600">Enter your 6-digit session PIN</p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Session PIN</label>
              <PinInput
                onComplete={setPin}
                length={6}
                data-testid="pin-input"
              />
            </div>
            
            <Button 
              onClick={handlePinSubmit}
              className="w-full"
              disabled={pin.length !== 6 || connectionStatus !== 'connected'}
              data-testid="join-session-button"
            >
              {connectionStatus !== 'connected' ? 'Connecting...' : 'Join Session'}
            </Button>

            <div className="text-center text-xs text-gray-500">
              <p>Get your PIN from the support agent</p>
              <div className={`mt-2 flex items-center justify-center space-x-2 ${
                connectionStatus === 'connected' ? 'text-green-600' : 'text-gray-400'
              }`}>
                <div className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected' ? 'bg-green-500' : 'bg-gray-400'
                }`}></div>
                <span>{connectionStatus === 'connected' ? 'Connected' : 'Connecting...'}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (screenState === 'camera-permission') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="w-16 h-16 bg-blue-500 rounded-full mx-auto mb-4 flex items-center justify-center">
              📹
            </div>
            <CardTitle className="text-xl font-bold">Camera Access Required</CardTitle>
            <p className="text-gray-600">Allow camera access to start the session</p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="text-center">
              <p className="text-sm text-gray-600 mb-4">
                The support agent needs to see your camera to provide assistance.
              </p>
              <Button 
                onClick={startLocalVideo}
                className="w-full"
                data-testid="allow-camera-button"
              >
                📷 Allow Camera Access
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (screenState === 'active-session') {
    return (
      <div className="min-h-screen bg-black flex flex-col">
        {/* Header */}
        <div className="bg-white/10 backdrop-blur-sm p-4 flex justify-between items-center">
          <div className="text-white">
            <h1 className="text-lg font-semibold">Support Session</h1>
            <p className="text-sm text-gray-300">PIN: {pin}</p>
          </div>
          <div className="text-white text-right">
            <p className="text-sm">Session Time</p>
            <p className="text-lg font-mono">{sessionTimer}</p>
          </div>
        </div>

        {/* Video Feed - Show agent's view of user's camera */}
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="relative w-full max-w-4xl aspect-video">
            {remoteStream ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted={false}
                className="w-full h-full object-cover rounded-lg"
                data-testid="remote-video"
              />
            ) : (
              <div className="w-full h-full bg-black rounded-lg flex items-center justify-center text-white">
                <div className="text-center">
                  <div className="text-4xl mb-4">📹</div>
                  <p className="text-lg">Connecting to agent...</p>
                  <p className="text-sm text-gray-400 mt-2">You will see what the agent sees</p>
                </div>
              </div>
            )}
            
            {/* Session info overlay */}
            <div className="absolute top-4 left-4 bg-black/50 backdrop-blur-sm rounded-lg p-2">
              <div className="flex items-center space-x-2 text-white text-sm">
                <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                <span>Live • Agent View</span>
              </div>
            </div>
            
            {/* Hidden local video for stream capture */}
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              style={{ display: 'none' }}
              data-testid="local-video-hidden"
            />
          </div>
        </div>

        {/* Controls */}
        <div className="bg-white/10 backdrop-blur-sm p-4">
          <div className="flex justify-center space-x-4">
            <Button 
              onClick={handleEndSession}
              variant="destructive"
              data-testid="end-session-button"
            >
              📞 End Session
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (screenState === 'session-complete') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="w-16 h-16 bg-green-500 rounded-full mx-auto mb-4 flex items-center justify-center">
              ✅
            </div>
            <CardTitle className="text-xl font-bold">Session Complete</CardTitle>
            <p className="text-gray-600">Thank you for using AugVue Assist</p>
          </CardHeader>
          <CardContent>
            <Button 
              onClick={() => {
                setPin('');
                setScreenState('pin-entry');
              }}
              className="w-full"
              data-testid="new-session-button"
            >
              Start New Session
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return null;
}