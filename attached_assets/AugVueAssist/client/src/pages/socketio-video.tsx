import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { io, Socket } from 'socket.io-client';

export default function SocketIOVideo() {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isStarted, setIsStarted] = useState(false);
  const [connectionState, setConnectionState] = useState('new');
  const [roomId, setRoomId] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const initializeSocket = () => {
    if (socketRef.current) return;
    
    const socket = io();
    socketRef.current = socket;

    socket.on('offer', async (offer: any) => {
      console.log('📨 Received offer');
      if (!peerConnectionRef.current) {
        createPeerConnection();
      }
      
      await peerConnectionRef.current!.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await peerConnectionRef.current!.createAnswer();
      await peerConnectionRef.current!.setLocalDescription(answer);
      socket.emit('answer', answer);
      console.log('📤 Sent answer');
    });

    socket.on('answer', async (answer: any) => {
      console.log('📨 Received answer');
      await peerConnectionRef.current!.setRemoteDescription(new RTCSessionDescription(answer));
    });

    socket.on('ice-candidate', async (candidate: any) => {
      console.log('📨 Received ICE candidate');
      try {
        await peerConnectionRef.current!.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('ICE candidate error:', err);
      }
    });

    socket.on('user-joined', () => {
      console.log('👤 User joined room');
    });

    socket.on('user-left', () => {
      console.log('👤 User left room');
      setRemoteStream(null);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
    });
  };

  const createPeerConnection = () => {
    const config = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };
    
    const pc = new RTCPeerConnection(config);
    peerConnectionRef.current = pc;

    pc.ontrack = (event) => {
      console.log('🎬 Remote track received!');
      setRemoteStream(event.streams[0]);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log('📡 Sending ICE candidate');
        socketRef.current?.emit('ice-candidate', event.candidate);
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('🔗 Connection state:', pc.connectionState);
      setConnectionState(pc.connectionState);
    };

    // Add local stream tracks
    if (localStream) {
      localStream.getTracks().forEach(track => {
        pc.addTrack(track, localStream);
      });
    }
  };

  const startVideo = async () => {
    try {
      console.log('🎥 Starting camera...');
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: true, 
        audio: false 
      });
      
      setLocalStream(stream);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      
      setIsStarted(true);
      initializeSocket();
      
      console.log('✅ Camera started successfully');
    } catch (error) {
      console.error('❌ Camera error:', error);
    }
  };

  const createRoom = () => {
    const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    setRoomId(newRoomId);
    
    if (socketRef.current) {
      socketRef.current.emit('join-room', newRoomId);
      console.log(`📋 Created room: ${newRoomId}`);
    }
  };

  const joinRoom = () => {
    if (!joinRoomId.trim()) return;
    
    if (socketRef.current) {
      socketRef.current.emit('join-room', joinRoomId);
      console.log(`🚪 Joined room: ${joinRoomId}`);
    }
  };

  const makeCall = async () => {
    if (!peerConnectionRef.current) {
      createPeerConnection();
    }
    
    console.log('📞 Making call...');
    const offer = await peerConnectionRef.current!.createOffer();
    await peerConnectionRef.current!.setLocalDescription(offer);
    socketRef.current?.emit('offer', offer);
    console.log('📤 Sent offer');
  };

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-6xl mx-auto">
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-center">Socket.IO Video Call</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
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

            {/* Controls */}
            <div className="space-y-4">
              {!isStarted ? (
                <Button onClick={startVideo} className="w-full">
                  Start Camera
                </Button>
              ) : (
                <div className="space-y-4">
                  {/* Room Management */}
                  {!roomId && !joinRoomId && (
                    <div className="space-y-2">
                      <Button onClick={createRoom} className="w-full">
                        Create Room
                      </Button>
                      
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          placeholder="Enter Room ID"
                          value={joinRoomId}
                          onChange={(e) => setJoinRoomId(e.target.value.toUpperCase())}
                          className="flex-1 px-3 py-2 border rounded"
                        />
                        <Button onClick={joinRoom} disabled={!joinRoomId.trim()}>
                          Join Room
                        </Button>
                      </div>
                    </div>
                  )}

                  {joinRoomId && !roomId && (
                    <div className="text-center">
                      <Badge variant="secondary" className="text-lg px-4 py-2 mb-4">
                        Joined Room: {joinRoomId}
                      </Badge>
                      <br />
                      <Button onClick={makeCall} className="mt-2">
                        Start Call
                      </Button>
                    </div>
                  )}

                  {roomId && (
                    <div className="text-center">
                      <Badge variant="secondary" className="text-lg px-4 py-2 mb-4">
                        Room ID: {roomId}
                      </Badge>
                      <br />
                      <Button onClick={makeCall} className="mt-2">
                        Start Call
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Status */}
              {isStarted && (
                <div className="text-center space-x-2">
                  <Badge variant={localStream ? 'default' : 'secondary'}>
                    Camera: {localStream ? 'Active' : 'Inactive'}
                  </Badge>
                  <Badge variant={remoteStream ? 'default' : 'secondary'}>
                    Remote: {remoteStream ? 'Connected' : 'Waiting'}
                  </Badge>
                  <Badge variant={connectionState === 'connected' ? 'default' : 'secondary'}>
                    WebRTC: {connectionState}
                  </Badge>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}