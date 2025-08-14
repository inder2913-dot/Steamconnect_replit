import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PinInput } from '@/components/pin-input';
import { io, Socket } from 'socket.io-client';

export default function UserPortal() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [userType, setUserType] = useState<'sender' | null>(null);
  const [status, setStatus] = useState('Disconnected');
  const [pin, setPin] = useState('');
  const [showPinEntry, setShowPinEntry] = useState(true);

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

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Create peer connection - exactly like simple-stream
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', event.candidate);
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
    };

    return pc;
  };

  // Start streaming - exactly like simple-stream
  const startStreaming = async () => {
    try {
      setUserType('sender');
      setStatus('Starting stream...');

      // Get user media
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false
      });

      setLocalStream(stream);

      // Set video element
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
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
          }
        });

        socket.on('answer', async (answer) => {
          await pc.setRemoteDescription(answer);
          console.log('Connected - streaming video');
          setStatus('Connected - streaming video');
        });

        socket.on('ice-candidate', async (candidate) => {
          await pc.addIceCandidate(candidate);
        });
      }

    } catch (error) {
      console.error('Error starting stream:', error);
      setStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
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
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
                data-testid="local-video"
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

        {/* CareAR Controls */}
        <Card>
          <CardHeader>
            <CardTitle>CareAR Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button 
                disabled={true}
                className="flex-1 bg-blue-500 hover:bg-blue-600"
                data-testid="start-streaming-button"
              >
                📹 Start Streaming (Sender)
              </Button>
              <Button 
                disabled={true}
                variant="secondary"
                className="flex-1"
                data-testid="join-as-receiver-button"
              >
                📺 Join as Receiver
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