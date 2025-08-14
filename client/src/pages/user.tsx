import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { io, Socket } from 'socket.io-client';
import { PinInput } from '@/components/pin-input';

export default function UserPortal() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const annotationCanvasRef = useRef<HTMLCanvasElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [status, setStatus] = useState('Disconnected');
  const [pin, setPin] = useState('');
  const [showPinEntry, setShowPinEntry] = useState(true);

  // Initialize socket connection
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

    // Handle annotation drawing from agent
    socketConnection.on('annotation-draw', (data) => {
      drawAnnotation(data);
    });

    // Handle annotation clearing from agent  
    socketConnection.on('annotation-clear', () => {
      clearAnnotations();
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Draw annotation on canvas
  const drawAnnotation = (data: any) => {
    const canvas = annotationCanvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const { type, startX, startY, endX, endY, color, size } = data;
    
    ctx.strokeStyle = color || '#ff0000';
    ctx.lineWidth = size || 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    if (type === 'pen' || type === 'highlighter') {
      if (type === 'highlighter') {
        ctx.globalAlpha = 0.3;
      }
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    } else if (type === 'arrow') {
      // Draw arrow
      const angle = Math.atan2(endY - startY, endX - startX);
      const headLength = 20;
      
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      
      // Arrow head
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - headLength * Math.cos(angle - Math.PI / 6), endY - headLength * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - headLength * Math.cos(angle + Math.PI / 6), endY - headLength * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    } else if (type === 'circle') {
      const radius = Math.sqrt(Math.pow(endX - startX, 2) + Math.pow(endY - startY, 2));
      ctx.beginPath();
      ctx.arc(startX, startY, radius, 0, 2 * Math.PI);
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

  // Create peer connection
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' }
      ]
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', event.candidate);
      }
    };

    pc.ontrack = (event) => {
      console.log('Received remote stream');
      const stream = event.streams[0];
      setRemoteStream(stream);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
      
      if (pc.connectionState === 'failed') {
        console.log('Connection failed, restarting...');
        setTimeout(() => {
          handlePinSubmit();
        }, 3000);
      }
    };

    return pc;
  };

  // Handle PIN submission and join session
  const handlePinSubmit = async () => {
    if (!pin || pin.length !== 6) {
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
        await startStreaming();
      } else {
        alert('Invalid PIN. Please check and try again.');
      }
    } catch (error) {
      console.error('Error joining session:', error);
      alert('Error joining session. Please try again.');
    }
  };

  // Start streaming as sender
  const startStreaming = async () => {
    try {
      setStatus('Starting camera...');

      // Get user camera
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false
      });

      setLocalStream(stream);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Create peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      // Add stream to peer connection
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });

      setStatus('Ready - streaming video');

      if (socket) {
        socket.emit('join-as-sender');
        
        // Handle receiver joining
        socket.on('receiver-joined', async () => {
          console.log('Receiver joined, creating offer');
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            console.log('Offer created, sending to receiver');
            socket.emit('offer', offer);
            setStatus('Connected - streaming video');
          } catch (err) {
            console.error('Error creating offer:', err);
          }
        });

        socket.on('answer', async (answer) => {
          try {
            await pc.setRemoteDescription(answer);
            setStatus('Connected - streaming video');
          } catch (err) {
            console.error('Error handling answer:', err);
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

    } catch (error) {
      console.error('Error starting stream:', error);
      setStatus('Camera error: ' + (error as Error).message);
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
              disabled={pin.length !== 6}
              data-testid="join-session-button"
            >
              Join Session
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

  // Show streaming interface
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* User Camera */}
        <Card>
          <CardHeader>
            <CardTitle>Your Camera</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
                data-testid="local-video"
              />
              
              {/* Annotation canvas overlay */}
              <canvas
                ref={annotationCanvasRef}
                width={640}
                height={360}
                className="absolute top-0 left-0 w-full h-full pointer-events-none"
                style={{ zIndex: 10 }}
                data-testid="annotation-canvas"
              />
              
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
                  ● LIVE
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Controls */}
        <Card>
          <CardHeader>
            <CardTitle>Session Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button 
              onClick={stopStreaming}
              variant="destructive"
              className="w-full"
              data-testid="stop-button"
            >
              End Session
            </Button>
            <div className="text-center text-sm text-gray-600">
              <p>Status: {status}</p>
              <p>Session PIN: {pin}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}