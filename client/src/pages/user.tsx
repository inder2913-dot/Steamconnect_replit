import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PinInput } from '@/components/pin-input';
import { io, Socket } from 'socket.io-client';

export default function UserPortal() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const returnVideoRef = useRef<HTMLVideoElement>(null);
  const annotationCanvasRef = useRef<HTMLCanvasElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [returnStream, setReturnStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [returnPeerConnection, setReturnPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [userType, setUserType] = useState<'sender' | null>(null);
  const [status, setStatus] = useState('Disconnected');
  const [pin, setPin] = useState('');
  const [showPinEntry, setShowPinEntry] = useState(true);
  const [showLocalVideo, setShowLocalVideo] = useState(true);

  // Initialize socket connection - exactly like simple-stream
  useEffect(() => {
    const socketConnection = io();
    
    socketConnection.on('connect', () => {
      console.log('Connected to server');
      setStatus('Connected to server');
    });

    socketConnection.on('disconnect', () => {
      console.log('Disconnected from server');
      setStatus('Disconnected');
    });

    // Handle annotation drawing from agents
    socketConnection.on('annotation-draw', (data) => {
      drawAnnotation(data);
    });

    socketConnection.on('annotation-clear', () => {
      clearAnnotations();
    });

    // Handle return stream from agent
    socketConnection.on('return-offer', async (offer) => {
      console.log('User: Received return offer from agent');
      
      // Create return peer connection to receive agent's annotated stream
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun.stunprotocol.org:3478' }
        ],
        iceCandidatePoolSize: 10
      });
      
      pc.ontrack = (event) => {
        console.log('User: Received return stream from agent');
        const [stream] = event.streams;
        setReturnStream(stream);
        
        if (returnVideoRef.current) {
          returnVideoRef.current.srcObject = stream;
          returnVideoRef.current.play().catch(err => {
            console.log('User: Return video autoplay prevented:', err);
          });
        }
        
        // Hide local video when we get the return stream
        setShowLocalVideo(false);
        console.log('User: Switched to agent annotated view');
      };
      
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socketConnection.emit('return-ice-candidate', {
            sessionId: pin,
            candidate: event.candidate
          });
        }
      };
      
      try {
        await pc.setRemoteDescription(offer);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        
        socketConnection.emit('return-answer', {
          sessionId: pin,
          answer: answer
        });
        
        console.log('User: Sent return answer to agent');
      } catch (error) {
        console.error('User: Error handling return offer:', error);
      }
      
      setReturnPeerConnection(pc);
    });

    socketConnection.on('return-ice-candidate', async (data) => {
      console.log('User: Received return ICE candidate from agent');
      if (returnPeerConnection && data.candidate) {
        try {
          await returnPeerConnection.addIceCandidate(data.candidate);
        } catch (error) {
          console.error('User: Error adding return ICE candidate:', error);
        }
      }
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Draw annotation on canvas overlay
  const drawAnnotation = (data: any) => {
    const canvas = annotationCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.strokeStyle = data.color || '#ff0000';
    ctx.lineWidth = data.size || 3;
    ctx.lineCap = 'round';

    if (data.type === 'pen' || data.type === 'highlighter') {
      ctx.globalCompositeOperation = data.type === 'highlighter' ? 'multiply' : 'source-over';
      ctx.globalAlpha = data.type === 'highlighter' ? 0.4 : 1;
      
      if (data.points && data.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(data.points[0].x * canvas.width, data.points[0].y * canvas.height);
        for (let i = 1; i < data.points.length; i++) {
          ctx.lineTo(data.points[i].x * canvas.width, data.points[i].y * canvas.height);
        }
        ctx.stroke();
      }
    } else if (data.type === 'arrow') {
      const startX = data.startPoint.x * canvas.width;
      const startY = data.startPoint.y * canvas.height;
      const endX = data.endPoint.x * canvas.width;
      const endY = data.endPoint.y * canvas.height;
      
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      
      // Draw arrow line
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      
      // Draw arrow head
      const angle = Math.atan2(endY - startY, endX - startX);
      const headLength = 20;
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - headLength * Math.cos(angle - Math.PI / 6), endY - headLength * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - headLength * Math.cos(angle + Math.PI / 6), endY - headLength * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    } else if (data.type === 'circle') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      
      const centerX = data.center.x * canvas.width;
      const centerY = data.center.y * canvas.height;
      const radius = data.radius * Math.min(canvas.width, canvas.height);
      
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      ctx.stroke();
    }
    
    ctx.globalAlpha = 1;
  };

  // Clear all annotations
  const clearAnnotations = () => {
    const canvas = annotationCanvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // Resize canvas to match video dimensions
  const resizeCanvas = () => {
    const video = localVideoRef.current;
    const canvas = annotationCanvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.offsetWidth;
    canvas.height = video.offsetHeight;
  };

  // Create peer connection with multiple STUN servers for better connectivity
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun.stunprotocol.org:3478' }
      ],
      iceCandidatePoolSize: 10
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', event.candidate);
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
      
      // Handle failed connections by restarting
      if (pc.connectionState === 'failed') {
        console.log('Connection failed, attempting restart...');
        setTimeout(() => {
          if (pc.connectionState === 'failed') {
            console.log('Restarting connection...');
            stopStreaming();
            // Auto-restart after a delay
            setTimeout(() => {
              if (pin) {
                handlePinSubmit();
              }
            }, 2000);
          }
        }, 3000);
      }
    };

    return pc;
  };

  // Start streaming - exactly like simple-stream with mobile error handling
  const startStreaming = async () => {
    try {
      setUserType('sender');
      setStatus('Starting stream...');

      // Get user media with mobile-friendly constraints
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 640 }, 
          height: { ideal: 480 },
          facingMode: 'user' // Use front camera on mobile
        },
        audio: false
      });

      setLocalStream(stream);

      // Set video element with error handling
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        
        // Handle video play promise for mobile
        try {
          await localVideoRef.current.play();
          console.log('Video is playing');
        } catch (playError) {
          console.log('Auto-play failed, user interaction required:', playError);
          // This is normal on mobile, video will play when user interacts
        }
      }

      // Create peer connection and add stream
      const pc = createPeerConnection();
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });
      setPeerConnection(pc);

      if (socket) {
        socket.emit('join-as-sender');
        
        // Handle receiver joining
        socket.on('receiver-joined', async () => {
          console.log('Receiver joined, creating offer');
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            console.log('Offer created and set, sending to receiver');
            socket.emit('offer', offer);
            setStatus('Connected - streaming video');
          } catch (err) {
            console.error('Error creating offer:', err);
            setStatus('Error creating offer: ' + err);
          }
        });

        socket.on('answer', async (answer) => {
          try {
            await pc.setRemoteDescription(answer);
            console.log('Connected - streaming video');
            setStatus('Connected - streaming video');
          } catch (err) {
            console.error('Error handling answer:', err);
            setStatus('Error handling answer: ' + err);
          }
        });

        socket.on('ice-candidate', async (candidate) => {
          try {
            await pc.addIceCandidate(candidate);
          } catch (err) {
            console.error('Error adding ICE candidate:', err);
          }
        });
      }

      setStatus('Ready - streaming video');

    } catch (error) {
      console.error('Error starting stream:', error);
      
      // Better error messages for mobile
      let errorMessage = 'Camera access failed';
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          errorMessage = 'Camera permission denied. Please allow camera access and try again.';
        } else if (error.name === 'NotFoundError') {
          errorMessage = 'No camera found on this device.';
        } else if (error.name === 'NotReadableError') {
          errorMessage = 'Camera is already in use by another app.';
        } else {
          errorMessage = `Camera error: ${error.message}`;
        }
      }
      
      setStatus('Error: ' + errorMessage);
      setShowPinEntry(true); // Return to PIN entry on error
    }
  };

  // Handle PIN submission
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
          console.log('Joined session as guest, PIN:', pin);
        }
        setShowPinEntry(false);
        // Auto-start streaming after PIN entry
        await startStreaming();
      } else {
        alert('Invalid PIN. Please check and try again.');
      }
    } catch (error) {
      console.error('Error joining session:', error);
      alert('Error joining session. Please try again.');
    }
  };

  // Stop streaming
  const stopStreaming = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }
    if (peerConnection) {
      peerConnection.close();
      setPeerConnection(null);
    }
    setUserType(null);
    setStatus('Stopped');
    setShowPinEntry(true);
    setPin('');
  };

  // Show PIN entry screen
  if (showPinEntry) {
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
              disabled={pin.length !== 6 || status === 'Disconnected'}
              data-testid="join-session-button"
            >
              {status === 'Disconnected' ? 'Connecting...' : 'Join Session'}
            </Button>

            <div className="text-center text-xs text-gray-500">
              <p>Get your PIN from the support agent</p>
              <div className={`mt-2 flex items-center justify-center space-x-2 ${
                status !== 'Disconnected' ? 'text-green-600' : 'text-gray-400'
              }`}>
                <div className={`w-2 h-2 rounded-full ${
                  status !== 'Disconnected' ? 'bg-green-500' : 'bg-gray-400'
                }`}></div>
                <span>{status !== 'Disconnected' ? 'Connected' : 'Connecting...'}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Show streaming interface - clean and simple
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Sender (Your Camera) */}
        <Card>
          <CardHeader>
            <CardTitle>Sender (Your Camera)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
              {/* Local video - hidden when return stream is active */}
              {showLocalVideo && (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  controls={false}
                  webkit-playsinline="true"
                  className="w-full h-full object-cover"
                  data-testid="local-video"
                  onLoadedMetadata={() => {
                    // Ensure video plays on mobile
                    if (localVideoRef.current) {
                      localVideoRef.current.play().catch(err => {
                        console.log('Video autoplay prevented:', err);
                      });
                    }
                    // Resize canvas when video loads
                    setTimeout(resizeCanvas, 100);
                  }}
                  onResize={resizeCanvas}
                />
              )}
              
              {/* Return video from agent - shows agent's annotated view */}
              {!showLocalVideo && returnStream && (
                <video
                  ref={returnVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                  data-testid="return-video"
                />
              )}
              {/* Only show annotation canvas on local video - return stream already has annotations baked in */}
              {showLocalVideo && (
                <canvas
                  ref={annotationCanvasRef}
                  width={640}
                  height={360}
                  className="absolute top-0 left-0 w-full h-full pointer-events-none"
                  style={{ zIndex: 10 }}
                  data-testid="annotation-canvas"
                />
              )}
              {!localStream && (
                <div className="absolute inset-0 flex items-center justify-center text-white">
                  <div className="text-center">
                    <div className="text-6xl mb-4">📹</div>
                    <p className="text-xl">Your Camera</p>
                  </div>
                </div>
              )}
              {localStream && (
                <div className="absolute top-4 right-4 bg-red-500 text-white px-3 py-2 rounded-full text-sm font-medium animate-pulse">
                  ● {showLocalVideo ? 'LIVE' : 'VIEWING AGENT SCREEN'}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* CareAR Controls */}
        <Card>
          <CardHeader>
            <CardTitle>CareAR Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button 
                onClick={handlePinSubmit}
                disabled={!pin || pin.length !== 6}
                className="flex-1 bg-blue-500 hover:bg-blue-600"
                data-testid="restart-connection-button"
              >
                🔄 Restart Connection
              </Button>
              <Button 
                onClick={() => {
                  setShowPinEntry(true);
                  setPin('');
                  stopStreaming();
                }}
                variant="secondary"
                className="flex-1"
                data-testid="change-pin-button"
              >
                🔢 Change PIN
              </Button>
            </div>
            <Button 
              onClick={stopStreaming}
              variant="destructive"
              className="w-full"
              data-testid="stop-button"
            >
              Stop
            </Button>
            <div className="text-center text-sm text-gray-600">
              <p>Status: {status}</p>
              <p>PIN: {pin}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}