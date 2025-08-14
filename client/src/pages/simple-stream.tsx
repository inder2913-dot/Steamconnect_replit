import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { io, Socket } from 'socket.io-client';

export default function SimpleStream() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [status, setStatus] = useState('Disconnected');
  const [userType, setUserType] = useState<'sender' | 'receiver' | null>(null);
  const [connectedUsers, setConnectedUsers] = useState<{ senders: number; receivers: number }>({ senders: 0, receivers: 0 });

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

    socketConnection.on('user-count', (counts) => {
      setConnectedUsers(counts);
      console.log('Connected users:', counts);
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Create peer connection
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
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
    };

    return pc;
  };

  // Start streaming as sender
  const startStreaming = async () => {
    try {
      setUserType('sender');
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

      setIsStreaming(true);
      setStatus('Ready to stream - waiting for receiver');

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
          } catch (err) {
            console.error('Error creating offer:', err);
            setStatus('Error creating offer: ' + err);
          }
        });

        socket.on('answer', async (answer) => {
          await pc.setRemoteDescription(answer);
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

  // Join as receiver
  const joinAsReceiver = async () => {
    try {
      setUserType('receiver');
      setStatus('Joining as receiver...');

      // Create peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      if (socket) {
        socket.emit('join-as-receiver');
        
        socket.on('offer', async (offer) => {
          console.log('Received offer from sender');
          try {
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log('Answer created and set, sending to sender');
            socket.emit('answer', answer);
            setStatus('Connected - receiving video');
          } catch (err) {
            console.error('Error handling offer:', err);
            setStatus('Error handling offer: ' + err);
          }
        });

        socket.on('ice-candidate', async (candidate) => {
          await pc.addIceCandidate(candidate);
        });
      }

    } catch (error) {
      console.error('Error joining as receiver:', error);
      setStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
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
    setRemoteStream(null);
    setIsStreaming(false);
    setUserType(null);
    setStatus('Stopped');
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-4xl font-bold text-center mb-8">Simple Video Streaming</h1>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        {/* Sender Video */}
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold text-center">Sender (Your Camera)</h2>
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
            {isStreaming && (
              <div className="absolute top-4 right-4 bg-red-500 text-white px-3 py-2 rounded-full text-sm font-medium animate-pulse">
                ● LIVE
              </div>
            )}
          </div>
        </div>

        {/* Receiver Video */}
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold text-center">Receiver (Server View)</h2>
          <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
              data-testid="remote-video"
            />
            {!remoteStream && (
              <div className="absolute inset-0 flex items-center justify-center text-white">
                <div className="text-center">
                  <div className="text-6xl mb-4">📺</div>
                  <p className="text-xl">Received Stream</p>
                  {connectedUsers.senders > 0 && connectedUsers.receivers > 0 && (
                    <p className="text-sm mt-2 text-yellow-300">Connecting...</p>
                  )}
                </div>
              </div>
            )}
            {remoteStream && (
              <div className="absolute top-4 left-4 bg-green-500 text-white px-3 py-2 rounded-full text-sm font-medium">
                ● RECEIVING
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-6">
        <div className="flex justify-center gap-4">
          <Button 
            onClick={startStreaming}
            disabled={userType !== null}
            size="lg"
            className="px-8 py-3"
            data-testid="button-start-streaming"
          >
            Start Streaming (Sender)
          </Button>
          <Button 
            onClick={joinAsReceiver}
            disabled={userType !== null}
            variant="secondary"
            size="lg"
            className="px-8 py-3"
            data-testid="button-join-receiver"
          >
            Join as Receiver
          </Button>
          <Button 
            onClick={stopStreaming}
            disabled={userType === null}
            variant="destructive"
            size="lg"
            className="px-8 py-3"
            data-testid="button-stop"
          >
            Stop
          </Button>
        </div>

        <div className="text-center">
          <p className="text-xl font-medium">Status: {status}</p>
          <p className="text-lg text-gray-600">Role: {userType || 'None'}</p>
          <p className="text-sm text-gray-500">
            Connected: {connectedUsers.senders} senders, {connectedUsers.receivers} receivers
          </p>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 className="text-xl font-semibold text-blue-800 mb-4">Instructions:</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-blue-700">
            <div>
              <h4 className="font-medium mb-2">On Phone (Sender):</h4>
              <ol className="list-decimal list-inside space-y-1">
                <li>Click "Start Streaming"</li>
                <li>Allow camera permission</li>
                <li>See your video on left</li>
              </ol>
            </div>
            <div>
              <h4 className="font-medium mb-2">On Computer (Receiver):</h4>
              <ol className="list-decimal list-inside space-y-1">
                <li>Click "Join as Receiver"</li>
                <li>See phone video on right</li>
                <li>Status shows "Connected"</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}