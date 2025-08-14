import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { io, Socket } from 'socket.io-client';

export default function WebRTCTest() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [status, setStatus] = useState<string>('Disconnected');
  const [role, setRole] = useState<'user' | 'admin'>('user');
  const [roomId] = useState<string>('WEBRTC-TEST');

  // Initialize socket connection
  useEffect(() => {
    const socketConnection = io('/', {
      path: '/socket.io',
      transports: ['websocket', 'polling']
    });

    socketConnection.on('connect', () => {
      console.log('Socket connected:', socketConnection.id);
      setStatus('Socket Connected');
    });

    socketConnection.on('disconnect', () => {
      console.log('Socket disconnected');
      setStatus('Socket Disconnected');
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
        console.log('Sending ICE candidate');
        socket.emit('ice-candidate', { 
          room: roomId, 
          candidate: event.candidate 
        });
      }
    };

    pc.ontrack = (event) => {
      console.log('Received remote stream');
      setRemoteStream(event.streams[0]);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
    };

    return pc;
  };

  // Start as user (sender)
  const startAsUser = async () => {
    try {
      setRole('user');
      setStatus('Starting camera...');

      // Get camera
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      });
      
      setLocalStream(stream);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Create peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      // Add tracks
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
        console.log('Added track to peer connection:', track.kind);
      });

      // Join room
      if (socket) {
        socket.emit('join', { room: roomId, role: 'user' });
        setStatus('Joined as User - Ready to send video');

        // Handle socket events
        socket.on('peer-joined', ({ role: peerRole }) => {
          if (peerRole === 'admin') {
            console.log('Admin joined, creating offer...');
            setTimeout(async () => {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socket.emit('offer', { room: roomId, sdp: offer });
              console.log('Offer sent');
            }, 100);
          }
        });

        socket.on('answer', async ({ sdp }) => {
          console.log('Received answer from admin');
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        });

        socket.on('ice-candidate', async ({ candidate }) => {
          await pc.addIceCandidate(candidate);
        });
      }

    } catch (err) {
      console.error('Error starting as user:', err);
      setStatus('Error: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  // Start as admin (receiver)
  const startAsAdmin = async () => {
    try {
      setRole('admin');
      setStatus('Starting as admin...');

      // Create peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      // Join room
      if (socket) {
        socket.emit('join', { room: roomId, role: 'admin' });
        setStatus('Joined as Admin - Waiting for video');

        // Handle socket events
        socket.on('offer', async ({ sdp }) => {
          console.log('Received offer from user');
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('answer', { room: roomId, sdp: answer });
          console.log('Answer sent');
        });

        socket.on('ice-candidate', async ({ candidate }) => {
          await pc.addIceCandidate(candidate);
        });
      }

    } catch (err) {
      console.error('Error starting as admin:', err);
      setStatus('Error: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const stop = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }
    if (peerConnection) {
      peerConnection.close();
      setPeerConnection(null);
    }
    setRemoteStream(null);
    setStatus('Stopped');
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">WebRTC Transmission Test</h1>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Local Video (User) */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Local Video (User/Sender)</h2>
          <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
            {!localStream && (
              <div className="absolute inset-0 flex items-center justify-center text-white">
                <div className="text-center">
                  <div className="text-4xl mb-2">📹</div>
                  <p>Your Camera</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Remote Video (Admin) */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Remote Video (Admin/Receiver)</h2>
          <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
            {!remoteStream && (
              <div className="absolute inset-0 flex items-center justify-center text-white">
                <div className="text-center">
                  <div className="text-4xl mb-2">📺</div>
                  <p>Received Video</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-4">
        <div className="flex gap-4 justify-center">
          <Button onClick={startAsUser} disabled={!!localStream || !!peerConnection}>
            Start as User (Send Video)
          </Button>
          <Button onClick={startAsAdmin} disabled={!!peerConnection} variant="secondary">
            Start as Admin (Receive Video)
          </Button>
          <Button onClick={stop} variant="destructive">
            Stop
          </Button>
        </div>

        <div className="text-center">
          <p className="text-lg font-medium">Status: {status}</p>
          <p className="text-sm text-gray-600">Role: {role}</p>
          <p className="text-sm text-gray-600">Room: {roomId}</p>
        </div>

        <div className="bg-blue-50 p-4 rounded-lg">
          <h3 className="font-medium text-blue-800 mb-2">Test Instructions:</h3>
          <ol className="text-sm text-blue-700 space-y-1">
            <li>1. **On Phone**: Click "Start as User" - allow camera access</li>
            <li>2. **On Another Device/Tab**: Click "Start as Admin"</li>
            <li>3. **Check**: Admin should see user's video feed</li>
            <li>4. **Watch Status**: Connection state should show "connected"</li>
          </ol>
        </div>
      </div>
    </div>
  );
}