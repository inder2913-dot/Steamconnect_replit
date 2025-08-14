import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function FixedVideo() {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [role, setRole] = useState<'caller' | 'receiver' | null>(null);
  const [connectionState, setConnectionState] = useState('new');

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidate[]>([]);

  const rtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      {
        urls: 'turn:relay1.expressturn.com:3478',
        username: 'ef4E5KYA5ZQZ8X18G3',
        credential: 'PQV3qanF4PAPzWe',
      }
    ],
    iceCandidatePoolSize: 10,
  };

  // Initialize peer connection
  const initializePeerConnection = () => {
    const pc = new RTCPeerConnection(rtcConfig);
    
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log('📡 Sending ICE candidate');
        wsRef.current?.send(JSON.stringify({
          type: 'ice-candidate',
          candidate: event.candidate,
          roomId: roomId || joinRoomId,
        }));
      }
    };

    pc.ontrack = (event) => {
      console.log('🎬 Remote track received!');
      const [remoteStream] = event.streams;
      setRemoteStream(remoteStream);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('🔗 Connection state:', pc.connectionState);
      setConnectionState(pc.connectionState);
      setIsConnected(pc.connectionState === 'connected');
    };

    pc.oniceconnectionstatechange = () => {
      console.log('🧊 ICE state:', pc.iceConnectionState);
    };

    return pc;
  };

  // Setup WebSocket connection
  const connectWebSocket = () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('✅ WebSocket connected');
    };

    ws.onmessage = async (event) => {
      const message = JSON.parse(event.data);
      console.log('📨 Message received:', message.type);

      if (!peerConnectionRef.current) {
        peerConnectionRef.current = initializePeerConnection();
        
        // Add local stream
        if (localStream) {
          localStream.getTracks().forEach(track => {
            peerConnectionRef.current!.addTrack(track, localStream);
          });
        }
      }

      const pc = peerConnectionRef.current;

      switch (message.type) {
        case 'offer':
          console.log('📨 Handling offer');
          await pc.setRemoteDescription(message.offer);
          
          // Add any pending ICE candidates
          for (const candidate of pendingCandidatesRef.current) {
            await pc.addIceCandidate(candidate);
          }
          pendingCandidatesRef.current = [];
          
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          
          ws.send(JSON.stringify({
            type: 'answer',
            answer: answer,
            roomId: joinRoomId,
          }));
          break;

        case 'answer':
          console.log('📨 Handling answer');
          await pc.setRemoteDescription(message.answer);
          break;

        case 'ice-candidate':
          if (pc.remoteDescription) {
            await pc.addIceCandidate(message.candidate);
          } else {
            // Queue candidates until remote description is set
            pendingCandidatesRef.current.push(message.candidate);
          }
          break;
      }
    };

    ws.onerror = (error) => {
      console.error('❌ WebSocket error:', error);
    };
  };

  // Start camera
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false,
      });
      
      setLocalStream(stream);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      
      return stream;
    } catch (error) {
      console.error('Camera error:', error);
      throw error;
    }
  };

  // Create room (caller)
  const createRoom = async () => {
    const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    setRoomId(newRoomId);
    setRole('caller');
    
    await startCamera();
    connectWebSocket();
    
    setTimeout(() => {
      wsRef.current?.send(JSON.stringify({
        type: 'join-room',
        roomId: newRoomId,
        role: 'caller',
      }));
    }, 1000);
  };

  // Join room (receiver)
  const joinRoom = async () => {
    if (!joinRoomId.trim()) return;
    
    setRole('receiver');
    const stream = await startCamera();
    connectWebSocket();
    
    setTimeout(async () => {
      if (!peerConnectionRef.current) {
        peerConnectionRef.current = initializePeerConnection();
        
        // Add stream tracks
        stream.getTracks().forEach(track => {
          peerConnectionRef.current!.addTrack(track, stream);
        });
      }

      // Join room first
      wsRef.current?.send(JSON.stringify({
        type: 'join-room',
        roomId: joinRoomId,
        role: 'receiver',
      }));

      // Create and send offer
      const offer = await peerConnectionRef.current.createOffer({
        offerToReceiveVideo: true,
      });
      await peerConnectionRef.current.setLocalDescription(offer);
      
      console.log('📤 Sending offer');
      wsRef.current?.send(JSON.stringify({
        type: 'offer',
        offer: offer,
        roomId: joinRoomId,
      }));
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-6xl mx-auto">
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-center">Fixed Video Call</CardTitle>
          </CardHeader>
          <CardContent>
            {!role && (
              <div className="text-center space-y-4">
                <Button 
                  onClick={createRoom}
                  className="w-full max-w-md block mx-auto"
                >
                  Create Room
                </Button>
                
                <div className="flex items-center space-x-2 max-w-md mx-auto">
                  <input
                    type="text"
                    placeholder="Enter Room ID"
                    value={joinRoomId}
                    onChange={(e) => setJoinRoomId(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 border rounded"
                  />
                  <Button 
                    onClick={joinRoom}
                    disabled={!joinRoomId.trim()}
                  >
                    Join Room
                  </Button>
                </div>
              </div>
            )}

            {roomId && (
              <div className="text-center mb-4">
                <Badge variant="secondary" className="text-lg px-4 py-2">
                  Room ID: {roomId}
                </Badge>
                <p className="text-sm text-gray-600 mt-2">
                  Share this Room ID with the other person
                </p>
              </div>
            )}

            {role && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Your Camera ({role})</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full aspect-video bg-black rounded"
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Remote Camera</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {remoteStream ? (
                      <video
                        ref={remoteVideoRef}
                        autoPlay
                        playsInline
                        className="w-full aspect-video bg-black rounded"
                      />
                    ) : (
                      <div className="w-full aspect-video bg-gray-800 rounded flex items-center justify-center text-white">
                        <div className="text-center">
                          <div className="text-2xl mb-2">📹</div>
                          <p>Waiting for remote video...</p>
                          <p className="text-sm">State: {connectionState}</p>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {role && (
              <div className="text-center mt-4 space-x-2">
                <Badge variant={isConnected ? 'default' : 'secondary'}>
                  {isConnected ? 'Connected' : 'Connecting...'}
                </Badge>
                <Badge variant={localStream ? 'default' : 'secondary'}>
                  Local: {localStream ? 'Active' : 'Inactive'}
                </Badge>
                <Badge variant={remoteStream ? 'default' : 'secondary'}>
                  Remote: {remoteStream ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}