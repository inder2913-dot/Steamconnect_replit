import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { io, Socket } from 'socket.io-client';
import { Video, VideoOff, Eye, Radio } from "lucide-react";

interface ConnectionCounts {
  senders: number;
  receivers: number;
  total: number;
}

export default function SimpleStream() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  
  const [isStreaming, setIsStreaming] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [connectionCounts, setConnectionCounts] = useState<ConnectionCounts>({
    senders: 0,
    receivers: 0,
    total: 0
  });
  const [isConnected, setIsConnected] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    // Initialize Socket.IO connection
    const socket = io('/', {
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to server');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from server');
      setIsConnected(false);
    });

    socket.on('user-count', (counts: ConnectionCounts) => {
      console.log('User count updated:', counts);
      setConnectionCounts(counts);
    });

    socket.on('offer', async (data: { offer: RTCSessionDescriptionInit }) => {
      console.log('Offer received:', data);
      if (!isReceiving) return;
      
      try {
        if (!peerConnectionRef.current) {
          createPeerConnection();
        }
        
        await peerConnectionRef.current!.setRemoteDescription(data.offer);
        const answer = await peerConnectionRef.current!.createAnswer();
        await peerConnectionRef.current!.setLocalDescription(answer);
        socket.emit('answer', { answer });
        console.log('Answer sent');
      } catch (error) {
        console.error('Error handling offer:', error);
      }
    });

    socket.on('answer', async (data: { answer: RTCSessionDescriptionInit }) => {
      console.log('Answer received:', data);
      if (!isStreaming) return;
      
      try {
        await peerConnectionRef.current!.setRemoteDescription(data.answer);
        console.log('Answer processed');
      } catch (error) {
        console.error('Error handling answer:', error);
      }
    });

    socket.on('ice-candidate', async (data: { candidate: RTCIceCandidateInit }) => {
      console.log('ICE candidate received:', data);
      try {
        if (peerConnectionRef.current && peerConnectionRef.current.remoteDescription) {
          await peerConnectionRef.current.addIceCandidate(data.candidate);
          console.log('ICE candidate added');
        }
      } catch (error) {
        console.error('Error adding ICE candidate:', error);
      }
    });

    socket.on('receiver-joined', async () => {
      console.log('Receiver joined');
      if (isStreaming && localStream && peerConnectionRef.current) {
        try {
          const offer = await peerConnectionRef.current.createOffer();
          await peerConnectionRef.current.setLocalDescription(offer);
          socket.emit('offer', { offer });
          console.log('Offer sent');
        } catch (error) {
          console.error('Error creating offer:', error);
        }
      }
    });

    return () => {
      socket.close();
    };
  }, [isStreaming, isReceiving, localStream]);

  const createPeerConnection = () => {
    const configuration: RTCConfiguration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    };

    const peerConnection = new RTCPeerConnection(configuration);
    peerConnectionRef.current = peerConnection;

    peerConnection.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        console.log('ICE candidate generated');
        socketRef.current.emit('ice-candidate', { candidate: event.candidate });
      }
    };

    peerConnection.ontrack = (event) => {
      console.log('Remote track received');
      const [stream] = event.streams;
      setRemoteStream(stream);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
      }
    };

    peerConnection.onconnectionstatechange = () => {
      console.log('Connection state:', peerConnection.connectionState);
    };

    return peerConnection;
  };

  // Update video elements when streams change
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  const handleStartStreaming = async () => {
    try {
      console.log('Starting stream...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        },
        audio: true,
      });

      setLocalStream(stream);
      setIsStreaming(true);

      // Create peer connection and add tracks
      const peerConnection = createPeerConnection();
      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });

      socketRef.current?.emit('join-as-sender');
      console.log('Joined as sender');
    } catch (error) {
      console.error('Error starting stream:', error);
    }
  };

  const handleStopStreaming = () => {
    console.log('Stopping stream...');
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
    }
    setLocalStream(null);
    setIsStreaming(false);
    
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    
    socketRef.current?.emit('leave-room');
  };

  const handleJoinAsReceiver = () => {
    console.log('Joining as receiver...');
    setIsReceiving(true);
    createPeerConnection();
    socketRef.current?.emit('join-as-receiver');
  };

  const handleLeaveStream = () => {
    console.log('Leaving stream...');
    setIsReceiving(false);
    setRemoteStream(null);
    
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    
    socketRef.current?.emit('leave-room');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-center mb-8 text-slate-800">Simple Video Stream</h1>
        
        {/* Connection Status */}
        <div className="text-center mb-8">
          <Badge variant={isConnected ? "default" : "destructive"} className="mr-4">
            {isConnected ? "Connected" : "Disconnected"}
          </Badge>
          <Badge variant="outline">
            Users: {connectionCounts.total}
          </Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Sender Panel */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold flex items-center">
                  <Radio className="mr-2 h-5 w-5 text-blue-600" />
                  Sender
                </h2>
                {isStreaming && (
                  <Badge className="bg-red-500 text-white">
                    <div className="w-2 h-2 bg-white rounded-full animate-pulse mr-1"></div>
                    LIVE
                  </Badge>
                )}
              </div>

              {/* Video Container */}
              <div className="relative bg-slate-900 rounded-lg overflow-hidden mb-4 aspect-video">
                {!localStream ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-center">
                      <VideoOff className="text-slate-400 h-12 w-12 mb-3 mx-auto" />
                      <p className="text-slate-300 text-sm">Camera not active</p>
                    </div>
                  </div>
                ) : (
                  <video 
                    ref={localVideoRef}
                    className="w-full h-full object-cover" 
                    autoPlay 
                    muted 
                    playsInline
                    data-testid="local-video"
                  />
                )}
              </div>

              {/* Controls */}
              <div className="space-y-2">
                {!isStreaming ? (
                  <Button 
                    onClick={handleStartStreaming}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                    data-testid="button-start-streaming"
                  >
                    <Video className="mr-2 h-4 w-4" />
                    Start Streaming
                  </Button>
                ) : (
                  <Button 
                    onClick={handleStopStreaming}
                    variant="destructive"
                    className="w-full"
                    data-testid="button-stop-streaming"
                  >
                    Stop Streaming
                  </Button>
                )}
              </div>

              <div className="mt-4 text-sm text-slate-600">
                Viewers: {connectionCounts.receivers}
              </div>
            </CardContent>
          </Card>

          {/* Receiver Panel */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold flex items-center">
                  <Eye className="mr-2 h-5 w-5 text-green-600" />
                  Receiver
                </h2>
                {isReceiving && remoteStream && (
                  <Badge className="bg-green-500 text-white">
                    <div className="w-2 h-2 bg-white rounded-full animate-bounce mr-1"></div>
                    RECEIVING
                  </Badge>
                )}
              </div>

              {/* Video Container */}
              <div className="relative bg-slate-900 rounded-lg overflow-hidden mb-4 aspect-video">
                {!remoteStream ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-center">
                      <Eye className="text-slate-400 h-12 w-12 mb-3 mx-auto" />
                      <p className="text-slate-300 text-sm">Waiting for stream...</p>
                    </div>
                  </div>
                ) : (
                  <video 
                    ref={remoteVideoRef}
                    className="w-full h-full object-cover" 
                    autoPlay 
                    playsInline
                    data-testid="remote-video"
                  />
                )}
              </div>

              {/* Controls */}
              <div className="space-y-2">
                {!isReceiving ? (
                  <Button 
                    onClick={handleJoinAsReceiver}
                    className="w-full bg-green-600 hover:bg-green-700"
                    data-testid="button-join-receiver"
                  >
                    <Eye className="mr-2 h-4 w-4" />
                    Join as Receiver
                  </Button>
                ) : (
                  <Button 
                    onClick={handleLeaveStream}
                    variant="secondary"
                    className="w-full"
                    data-testid="button-leave-stream"
                  >
                    Leave Stream
                  </Button>
                )}
              </div>

              <div className="mt-4 text-sm text-slate-600">
                Streamers: {connectionCounts.senders}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Debug Info */}
        <div className="mt-8 p-4 bg-slate-100 rounded-lg text-sm">
          <h3 className="font-semibold mb-2">Debug Info:</h3>
          <div>Local Stream: {localStream ? 'Active' : 'Inactive'}</div>
          <div>Remote Stream: {remoteStream ? 'Active' : 'Inactive'}</div>
          <div>Is Streaming: {isStreaming ? 'Yes' : 'No'}</div>
          <div>Is Receiving: {isReceiving ? 'Yes' : 'No'}</div>
          <div>Socket Connected: {isConnected ? 'Yes' : 'No'}</div>
        </div>
      </div>
    </div>
  );
}