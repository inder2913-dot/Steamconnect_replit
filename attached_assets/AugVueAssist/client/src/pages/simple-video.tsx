import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function SimpleVideo() {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<string>('new');
  const [isInitiator, setIsInitiator] = useState<boolean | null>(null);
  const [roomId, setRoomId] = useState<string>('');
  const [joinRoomId, setJoinRoomId] = useState<string>('');

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const configuration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      // Public TURN servers for NAT traversal
      {
        urls: 'turn:openrelay.metered.ca:80',
        username: 'openrelayproject',
        credential: 'openrelayproject'
      },
      {
        urls: 'turn:openrelay.metered.ca:443',
        username: 'openrelayproject', 
        credential: 'openrelayproject'
      },
      {
        urls: 'turn:openrelay.metered.ca:443?transport=tcp',
        username: 'openrelayproject',
        credential: 'openrelayproject'
      }
    ]
  };

  // Generate random room ID
  const generateRoomId = () => Math.random().toString(36).substring(2, 8).toUpperCase();

  // Start camera
  const startCamera = async () => {
    try {
      console.log('🎥 Starting camera...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      
      console.log('🎥 Camera started successfully!');
      console.log('🎥 Video tracks:', stream.getVideoTracks().map(t => `${t.kind}: ${t.label} (enabled: ${t.enabled})`));
      console.log('🎥 Stream active:', stream.active);
      
      setLocalStream(stream);
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        console.log('🎥 Local video element updated');
      }
      
      return stream;
    } catch (error) {
      console.error('🚨 Camera error:', error);
      // Fallback to front camera
      try {
        console.log('🎥 Trying front camera fallback...');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false
        });
        console.log('🎥 Front camera fallback successful');
        setLocalStream(stream);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        return stream;
      } catch (fallbackError) {
        console.error('🚨 Fallback camera error:', fallbackError);
        throw fallbackError;
      }
    }
  };

  // Create peer connection
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection(configuration);
    
    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current) {
        console.log('🧊 Sending ICE candidate:', event.candidate.type);
        wsRef.current.send(JSON.stringify({
          type: 'ice-candidate',
          candidate: event.candidate,
          roomId: roomId || joinRoomId
        }));
      } else if (!event.candidate) {
        console.log('🧊 ICE gathering complete');
      }
    };

    pc.ontrack = (event) => {
      console.log('📹 RECEIVED REMOTE TRACK!', event.streams[0]);
      console.log('📹 Remote stream tracks:', event.streams[0].getTracks().map(t => `${t.kind}: ${t.enabled}`));
      setRemoteStream(event.streams[0]);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0];
        console.log('📹 Remote video element updated!');
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('🔗 Connection state:', pc.connectionState);
      setConnectionState(pc.connectionState);
    };

    pc.oniceconnectionstatechange = () => {
      console.log('🧊 ICE connection state:', pc.iceConnectionState);
      if (pc.iceConnectionState === 'failed') {
        console.log('🚨 ICE connection failed - may need TURN servers');
      }
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        console.log('✅ ICE connection established successfully!');
      }
    };

    pc.onicegatheringstatechange = () => {
      console.log('🧊 ICE gathering state:', pc.iceGatheringState);
    };

    return pc;
  };

  // Connect WebSocket
  const connectWebSocket = () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    console.log('Connecting to:', wsUrl);
    console.log('window.location.host:', window.location.host);
    console.log('window.location.protocol:', window.location.protocol);
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('WebSocket connected');
    };

    ws.onmessage = async (event) => {
      const message = JSON.parse(event.data);
      console.log('Received message:', message.type);

      if (!peerConnectionRef.current) {
        peerConnectionRef.current = createPeerConnection();
        
        // Add local stream tracks
        if (localStream) {
          console.log('🎬 Adding local tracks to peer connection...');
          localStream.getTracks().forEach(track => {
            console.log('🎬 Adding track:', track.kind, 'enabled:', track.enabled);
            peerConnectionRef.current!.addTrack(track, localStream);
          });
          console.log('🎬 All tracks added to peer connection');
        } else {
          console.log('🚨 No local stream available to add tracks');
        }
      }

      const pc = peerConnectionRef.current;

      switch (message.type) {
        case 'offer':
          console.log('📨 Received offer');
          console.log('📨 Offer details:', message.offer);
          await pc.setRemoteDescription(message.offer);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          console.log('📤 Sending answer');
          ws.send(JSON.stringify({
            type: 'answer',
            answer: answer,
            roomId: joinRoomId
          }));
          break;

        case 'answer':
          console.log('📨 Received answer');
          console.log('📨 Answer details:', message.answer);
          await pc.setRemoteDescription(message.answer);
          break;

        case 'ice-candidate':
          console.log('📨 Received ICE candidate:', message.candidate?.type);
          if (message.candidate) {
            await pc.addIceCandidate(message.candidate);
            console.log('🧊 ICE candidate added successfully');
          }
          break;
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    ws.onclose = (event) => {
      console.log('WebSocket closed:', event.code, event.reason);
    };
  };

  // Create room (initiator)
  const createRoom = async () => {
    const newRoomId = generateRoomId();
    setRoomId(newRoomId);
    setIsInitiator(true);
    
    const stream = await startCamera();
    connectWebSocket();
    
    setTimeout(() => {
      if (wsRef.current) {
        wsRef.current.send(JSON.stringify({
          type: 'join-room',
          roomId: newRoomId,
          role: 'initiator'
        }));
      }
    }, 1000);
  };

  // Join room
  const joinRoom = async () => {
    if (!joinRoomId.trim()) return;
    
    setIsInitiator(false);
    const stream = await startCamera();
    connectWebSocket();
    
    setTimeout(async () => {
      if (!peerConnectionRef.current) {
        peerConnectionRef.current = createPeerConnection();
        
        // Add local stream tracks
        if (stream) {
          console.log('🎬 Adding local tracks to peer connection (joiner)...');
          stream.getTracks().forEach(track => {
            console.log('🎬 Adding track:', track.kind, 'enabled:', track.enabled);
            peerConnectionRef.current!.addTrack(track, stream);
          });
          console.log('🎬 All tracks added to peer connection (joiner)');
        } else {
          console.log('🚨 No local stream available to add tracks (joiner)');
        }
      }

      // Create and send offer
      console.log('📤 Creating offer...');
      const offer = await peerConnectionRef.current.createOffer();
      await peerConnectionRef.current.setLocalDescription(offer);
      console.log('📤 Offer created:', offer);
      
      if (wsRef.current) {
        wsRef.current.send(JSON.stringify({
          type: 'join-room',
          roomId: joinRoomId,
          role: 'joiner'
        }));
        
        setTimeout(() => {
          console.log('📤 Sending offer to room:', joinRoomId);
          wsRef.current!.send(JSON.stringify({
            type: 'offer',
            offer: offer,
            roomId: joinRoomId
          }));
        }, 500);
      }
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-6xl mx-auto">
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-center">Simple Video Call</CardTitle>
          </CardHeader>
          <CardContent>
            {isInitiator === null && (
              <div className="text-center space-y-4">
                <div className="space-y-4">
                  <Button 
                    onClick={createRoom}
                    className="w-full max-w-md"
                    data-testid="button-create-room"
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
                      data-testid="input-room-id"
                    />
                    <Button 
                      onClick={joinRoom}
                      disabled={!joinRoomId.trim()}
                      data-testid="button-join-room"
                    >
                      Join
                    </Button>
                  </div>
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

            {isInitiator !== null && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Local Video */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Your Camera</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full aspect-video bg-black rounded"
                      data-testid="video-local"
                    />
                  </CardContent>
                </Card>

                {/* Remote Video */}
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
                        data-testid="video-remote"
                      />
                    ) : (
                      <div className="w-full aspect-video bg-gray-800 rounded flex items-center justify-center text-white">
                        <div className="text-center">
                          <div className="text-2xl mb-2">📹</div>
                          <p>Waiting for remote video...</p>
                          <p className="text-sm text-gray-400">Connection: {connectionState}</p>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {isInitiator !== null && (
              <div className="text-center mt-4 space-x-4">
                <Badge variant={connectionState === 'connected' ? 'default' : 'secondary'}>
                  Connection: {connectionState}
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