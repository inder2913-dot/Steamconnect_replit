import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useWebRTC } from "@/hooks/use-webrtc";
import { useSocket } from "@/hooks/use-socket";
import { Video, VideoOff, Eye, Radio } from "lucide-react";

interface ConnectionCounts {
  senders: number;
  receivers: number;
  total: number;
}

export default function SimpleStream() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const [isStreaming, setIsStreaming] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [connectionCounts, setConnectionCounts] = useState<ConnectionCounts>({
    senders: 0,
    receivers: 0,
    total: 0
  });

  const { socket, isConnected } = useSocket();
  const {
    localStream,
    remoteStream,
    startLocalStream,
    stopLocalStream,
    createOffer,
    createAnswer,
    setRemoteDescription,
    addIceCandidate,
    cleanup
  } = useWebRTC();

  // Update video elements when streams change
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      console.log('Local video element updated with stream');
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      console.log('Remote video element updated with stream');
    }
  }, [remoteStream]);

  // Socket event handlers
  useEffect(() => {
    if (!socket) return;

    const handleUserCount = (counts: ConnectionCounts) => {
      console.log('User count updated:', counts);
      setConnectionCounts(counts);
    };

    const handleOffer = async (data: { offer: RTCSessionDescriptionInit }) => {
      console.log('🔵 Offer received:', data, 'isReceiving:', isReceiving);
      if (!isReceiving) {
        console.log('Ignoring offer - not receiving');
        return;
      }
      
      try {
        console.log('Setting remote description...');
        await setRemoteDescription(data.offer);
        console.log('Creating answer...');
        const answer = await createAnswer();
        console.log('Answer created:', answer);
        socket.emit('answer', { answer });
        console.log('✅ Answer sent');
      } catch (error) {
        console.error('❌ Error handling offer:', error);
      }
    };

    const handleAnswer = async (data: { answer: RTCSessionDescriptionInit }) => {
      console.log('🟢 Answer received:', data, 'isStreaming:', isStreaming);
      if (!isStreaming) {
        console.log('Ignoring answer - not streaming');
        return;
      }
      
      try {
        console.log('Setting remote description from answer...');
        await setRemoteDescription(data.answer);
        console.log('✅ Answer processed successfully');
      } catch (error) {
        console.error('❌ Error handling answer:', error);
      }
    };

    const handleIceCandidate = async (data: { candidate: RTCIceCandidateInit }) => {
      console.log('🧊 ICE candidate received:', data);
      try {
        await addIceCandidate(data.candidate);
        console.log('✅ ICE candidate added');
      } catch (error) {
        console.error('❌ Error adding ICE candidate:', error);
      }
    };

    const handleReceiverJoined = async () => {
      console.log('🔗 Receiver joined event received, isStreaming:', isStreaming, 'localStream:', !!localStream);
      if (isStreaming && localStream) {
        try {
          console.log('Creating offer...');
          const offer = await createOffer();
          console.log('Offer created successfully:', offer);
          socket.emit('offer', { offer });
          console.log('✅ Offer sent to receiver');
        } catch (error) {
          console.error('❌ Error creating offer:', error);
        }
      } else {
        console.log('Not creating offer - isStreaming:', isStreaming, 'localStream:', !!localStream);
      }
    };

    socket.on('user-count', handleUserCount);
    socket.on('offer', handleOffer);
    socket.on('answer', handleAnswer);
    socket.on('ice-candidate', handleIceCandidate);
    socket.on('receiver-joined', handleReceiverJoined);

    return () => {
      socket.off('user-count', handleUserCount);
      socket.off('offer', handleOffer);
      socket.off('answer', handleAnswer);
      socket.off('ice-candidate', handleIceCandidate);
      socket.off('receiver-joined', handleReceiverJoined);
    };
  }, [socket, isStreaming, isReceiving, setRemoteDescription, createAnswer, addIceCandidate, createOffer, localStream]);

  const handleStartStreaming = async () => {
    try {
      console.log('🎥 Starting local stream...');
      await startLocalStream();
      console.log('✅ Local stream started successfully');
      setIsStreaming(true);
      socket?.emit('join-as-sender');
      console.log('✅ Joined as sender');
    } catch (error) {
      console.error('❌ Error starting stream:', error);
    }
  };

  const handleStopStreaming = () => {
    console.log('🛑 Stopping stream...');
    stopLocalStream();
    setIsStreaming(false);
    socket?.emit('leave-room');
    console.log('✅ Stream stopped');
  };

  const handleJoinAsReceiver = async () => {
    console.log('👁️ Joining as receiver...');
    setIsReceiving(true);
    socket?.emit('join-as-receiver');
    console.log('✅ Joined as receiver');
  };

  const handleLeaveStream = () => {
    console.log('🚪 Leaving stream...');
    setIsReceiving(false);
    cleanup();
    socket?.emit('leave-room');
    console.log('✅ Left stream');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-center mb-8 text-slate-800">Simple Video Stream Test</h1>
        
        {/* Connection Status */}
        <div className="text-center mb-8">
          <Badge variant={isConnected ? "default" : "destructive"} className="mr-4">
            {isConnected ? "🟢 Connected" : "🔴 Disconnected"}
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
          <div>Local Stream: {localStream ? '✅ Active' : '❌ Inactive'}</div>
          <div>Remote Stream: {remoteStream ? '✅ Active' : '❌ Inactive'}</div>
          <div>Is Streaming: {isStreaming ? '✅ Yes' : '❌ No'}</div>
          <div>Is Receiving: {isReceiving ? '✅ Yes' : '❌ No'}</div>
          <div>Socket Connected: {isConnected ? '✅ Yes' : '❌ No'}</div>
        </div>
      </div>
    </div>
  );
}