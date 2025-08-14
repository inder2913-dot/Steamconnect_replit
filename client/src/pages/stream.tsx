import { useState, useRef, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useWebRTC } from "@/hooks/use-webrtc";
import { useSocket } from "@/hooks/use-socket";
import { 
  Video, 
  VideoOff, 
  Mic, 
  MicOff, 
  Play, 
  Pause, 
  Eye, 
  Satellite,
  LogOut,
  Wifi,
  Users,
  Radio,
  Info
} from "lucide-react";

interface ConnectionCounts {
  senders: number;
  receivers: number;
  total: number;
}

export default function Stream() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const [isStreaming, setIsStreaming] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [connectionCounts, setConnectionCounts] = useState<ConnectionCounts>({
    senders: 0,
    receivers: 0,
    total: 0
  });
  const [streamStatus, setStreamStatus] = useState("Disconnected");
  const [connectionStatus, setConnectionStatus] = useState("Ready");
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);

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
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Socket event handlers
  useEffect(() => {
    if (!socket) return;

    const handleUserCount = (counts: ConnectionCounts) => {
      setConnectionCounts(counts);
    };

    const handleOffer = async (data: { offer: RTCSessionDescriptionInit }) => {
      console.log('Offer received:', data, 'isReceiving:', isReceiving);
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
        console.log('Answer sent');
        setStreamStatus("Connected");
      } catch (error) {
        console.error('Error handling offer:', error);
        setStreamStatus("Error");
      }
    };

    const handleAnswer = async (data: { answer: RTCSessionDescriptionInit }) => {
      console.log('Answer received:', data, 'isStreaming:', isStreaming);
      if (!isStreaming) {
        console.log('Ignoring answer - not streaming');
        return;
      }
      
      try {
        console.log('Setting remote description from answer...');
        await setRemoteDescription(data.answer);
        console.log('Answer processed successfully');
        setConnectionStatus("Connected");
      } catch (error) {
        console.error('Error handling answer:', error);
        setConnectionStatus("Error");
      }
    };

    const handleIceCandidate = async (data: { candidate: RTCIceCandidateInit }) => {
      try {
        await addIceCandidate(data.candidate);
      } catch (error) {
        console.error('Error adding ICE candidate:', error);
      }
    };

    socket.on('user-count', handleUserCount);
    socket.on('offer', handleOffer);
    socket.on('answer', handleAnswer);
    socket.on('ice-candidate', handleIceCandidate);

    return () => {
      socket.off('user-count', handleUserCount);
      socket.off('offer', handleOffer);
      socket.off('answer', handleAnswer);
      socket.off('ice-candidate', handleIceCandidate);
    };
  }, [socket, isStreaming, isReceiving, setRemoteDescription, createAnswer, addIceCandidate]);

  const handleStartStreaming = async () => {
    try {
      console.log('Starting local stream...');
      await startLocalStream();
      console.log('Local stream started successfully');
      setIsStreaming(true);
      setConnectionStatus("Streaming");
      socket?.emit('join-as-sender');
      console.log('Joined as sender');
    } catch (error) {
      console.error('Error starting stream:', error);
      setConnectionStatus("Error - Camera Access Denied");
    }
  };

  const handleStopStreaming = () => {
    stopLocalStream();
    setIsStreaming(false);
    setConnectionStatus("Ready");
    socket?.emit('leave-room');
  };

  const handleJoinAsReceiver = async () => {
    console.log('Joining as receiver...');
    setIsReceiving(true);
    setStreamStatus("Connecting...");
    socket?.emit('join-as-receiver');
    console.log('Joined as receiver');
  };

  const handleLeaveStream = () => {
    setIsReceiving(false);
    setStreamStatus("Disconnected");
    cleanup();
    socket?.emit('leave-room');
  };

  const toggleAudio = () => {
    if (localStream) {
      const audioTracks = localStream.getAudioTracks();
      audioTracks.forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsAudioEnabled(!isAudioEnabled);
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      const videoTracks = localStream.getVideoTracks();
      videoTracks.forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  // Handle WebRTC signaling
  useEffect(() => {
    if (!socket) return;

    const handleReceiverJoined = async () => {
      console.log('Receiver joined event received, isStreaming:', isStreaming, 'localStream:', !!localStream);
      if (isStreaming && localStream) {
        try {
          console.log('Creating offer...');
          const offer = await createOffer();
          console.log('Offer created successfully:', offer);
          socket.emit('offer', { offer });
          console.log('Offer sent to receiver');
        } catch (error) {
          console.error('Error creating offer:', error);
        }
      } else {
        console.log('Not creating offer - isStreaming:', isStreaming, 'localStream:', !!localStream);
      }
    };

    socket.on('receiver-joined', handleReceiverJoined);

    return () => {
      socket.off('receiver-joined', handleReceiverJoined);
    };
  }, [socket, isStreaming, localStream, createOffer]);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-slate-800 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="bg-blue-500 rounded-lg p-2">
                <Video className="text-white h-5 w-5" />
              </div>
              <h1 className="text-xl font-bold">StreamConnect</h1>
            </div>
            
            <div className="flex items-center space-x-6">
              <div className="flex items-center space-x-2 text-sm">
                <div className={`w-2 h-2 rounded-full animate-pulse ${isConnected ? 'bg-emerald-400' : 'bg-red-400'}`}></div>
                <span className="text-slate-300">
                  {isConnected ? 'Server Connected' : 'Server Disconnected'}
                </span>
              </div>
              <div className="bg-slate-700 rounded-lg px-3 py-1">
                <span className="text-xs text-slate-300">Active Users: </span>
                <span className="text-white font-semibold">{connectionCounts.total}</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Streaming Interface */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Sender Panel */}
          <Card className="border border-slate-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <div className="bg-blue-100 rounded-lg p-2">
                    <Radio className="text-blue-600 h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800">Sender</h2>
                    <p className="text-sm text-slate-500">Start your video stream</p>
                  </div>
                </div>
                {isStreaming && (
                  <Badge variant="destructive" className="bg-red-500 text-white">
                    <div className="w-2 h-2 bg-white rounded-full animate-pulse mr-1"></div>
                    LIVE
                  </Badge>
                )}
              </div>

              {/* Video Container */}
              <div className="relative bg-slate-900 rounded-lg overflow-hidden mb-6 aspect-video">
                {!localStream ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-700 to-slate-900">
                    <div className="text-center">
                      <VideoOff className="text-slate-400 h-12 w-12 mb-3 mx-auto" />
                      <p className="text-slate-300 text-sm">Camera not active</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <video 
                      ref={localVideoRef}
                      className="w-full h-full object-cover" 
                      autoPlay 
                      muted 
                      playsInline
                      data-testid="local-video"
                    />
                    <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center">
                      <div className="bg-black bg-opacity-50 rounded-lg px-2 py-1">
                        <span className="text-white text-xs">Local Preview</span>
                      </div>
                      <div className="flex space-x-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="bg-black bg-opacity-50 text-white p-2 hover:bg-opacity-70"
                          onClick={toggleAudio}
                          data-testid="button-toggle-audio"
                        >
                          {isAudioEnabled ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="bg-black bg-opacity-50 text-white p-2 hover:bg-opacity-70"
                          onClick={toggleVideo}
                          data-testid="button-toggle-video"
                        >
                          {isVideoEnabled ? <Video className="h-3 w-3" /> : <VideoOff className="h-3 w-3" />}
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Control Buttons */}
              <div className="space-y-3">
                {!isStreaming ? (
                  <Button 
                    onClick={handleStartStreaming}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                    data-testid="button-start-streaming"
                  >
                    <Play className="mr-2 h-4 w-4" />
                    Start Streaming
                  </Button>
                ) : (
                  <Button 
                    onClick={handleStopStreaming}
                    variant="destructive"
                    className="w-full bg-red-600 hover:bg-red-700"
                    data-testid="button-stop-streaming"
                  >
                    <Pause className="mr-2 h-4 w-4" />
                    Pause Streaming
                  </Button>
                )}
              </div>

              {/* Status Information */}
              <div className="mt-4 p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">Viewers:</span>
                  <span className="font-medium text-slate-800" data-testid="text-viewer-count">
                    {connectionCounts.receivers}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm mt-1">
                  <span className="text-slate-600">Connection:</span>
                  <span className="font-medium text-emerald-600" data-testid="text-connection-status">
                    {connectionStatus}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Receiver Panel */}
          <Card className="border border-slate-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <div className="bg-emerald-100 rounded-lg p-2">
                    <Eye className="text-emerald-600 h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800">Receiver</h2>
                    <p className="text-sm text-slate-500">Watch incoming stream</p>
                  </div>
                </div>
                {isReceiving && remoteStream && (
                  <Badge className="bg-emerald-500 text-white">
                    <div className="w-2 h-2 bg-white rounded-full animate-bounce mr-1"></div>
                    RECEIVING
                  </Badge>
                )}
              </div>

              {/* Video Container */}
              <div className="relative bg-slate-900 rounded-lg overflow-hidden mb-6 aspect-video">
                {!remoteStream ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-700 to-slate-900">
                    <div className="text-center">
                      <Satellite className="text-slate-400 h-12 w-12 mb-3 mx-auto" />
                      <p className="text-slate-300 text-sm">Waiting for stream...</p>
                      <div className="flex justify-center mt-3">
                        <div className="flex space-x-1">
                          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{animationDelay: '0ms'}}></div>
                          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{animationDelay: '150ms'}}></div>
                          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{animationDelay: '300ms'}}></div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <video 
                      ref={remoteVideoRef}
                      className="w-full h-full object-cover" 
                      autoPlay 
                      playsInline
                      data-testid="remote-video"
                    />
                    <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center">
                      <div className="bg-black bg-opacity-50 rounded-lg px-2 py-1">
                        <span className="text-white text-xs">Remote Stream</span>
                      </div>
                      <div className="bg-black bg-opacity-50 rounded-lg px-2 py-1">
                        <span className="text-white text-xs">HD</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Control Buttons */}
              <div className="space-y-3">
                {!isReceiving ? (
                  <Button 
                    onClick={handleJoinAsReceiver}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    data-testid="button-join-receiver"
                  >
                    <Satellite className="mr-2 h-4 w-4" />
                    Join as Receiver
                  </Button>
                ) : (
                  <Button 
                    onClick={handleLeaveStream}
                    variant="secondary"
                    className="w-full bg-slate-600 hover:bg-slate-700 text-white"
                    data-testid="button-leave-stream"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Leave Stream
                  </Button>
                )}
              </div>

              {/* Status Information */}
              <div className="mt-4 p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">Stream Status:</span>
                  <span className="font-medium text-slate-800" data-testid="text-stream-status">
                    {streamStatus}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm mt-1">
                  <span className="text-slate-600">Quality:</span>
                  <span className="font-medium text-emerald-600" data-testid="text-video-quality">
                    {remoteStream ? 'HD' : '-'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Connection Details */}
        <Card className="mt-8 border border-slate-200">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3 mb-4">
              <div className="bg-slate-100 rounded-lg p-2">
                <Wifi className="text-slate-600 h-5 w-5" />
              </div>
              <h3 className="text-lg font-semibold text-slate-800">Connection Details</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="text-center p-4 bg-slate-50 rounded-lg">
                <div className="text-2xl font-bold text-blue-600" data-testid="text-active-senders">
                  {connectionCounts.senders}
                </div>
                <div className="text-sm text-slate-600">Active Senders</div>
              </div>
              <div className="text-center p-4 bg-slate-50 rounded-lg">
                <div className="text-2xl font-bold text-emerald-600" data-testid="text-active-receivers">
                  {connectionCounts.receivers}
                </div>
                <div className="text-sm text-slate-600">Active Receivers</div>
              </div>
              <div className="text-center p-4 bg-slate-50 rounded-lg">
                <div className="text-2xl font-bold text-slate-600" data-testid="text-total-connections">
                  {connectionCounts.total}
                </div>
                <div className="text-sm text-slate-600">Total Connections</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Instructions */}
        <Card className="mt-8 bg-blue-50 border border-blue-200">
          <CardContent className="p-6">
            <div className="flex items-start space-x-3">
              <div className="bg-blue-100 rounded-lg p-2 mt-1">
                <Info className="text-blue-600 h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-blue-900 mb-2">How to use StreamConnect</h3>
                <div className="space-y-2 text-sm text-blue-800">
                  <div className="flex items-center space-x-2">
                    <span className="bg-blue-200 text-blue-900 rounded-full w-5 h-5 flex items-center justify-center text-xs font-medium">1</span>
                    <span>On your phone or sending device, click "Start Streaming" to begin broadcasting</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="bg-blue-200 text-blue-900 rounded-full w-5 h-5 flex items-center justify-center text-xs font-medium">2</span>
                    <span>On your receiving device, click "Join as Receiver" to watch the stream</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="bg-blue-200 text-blue-900 rounded-full w-5 h-5 flex items-center justify-center text-xs font-medium">3</span>
                    <span>WebRTC will automatically establish a direct connection between devices</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="bg-blue-200 text-blue-900 rounded-full w-5 h-5 flex items-center justify-center text-xs font-medium">4</span>
                    <span>Enjoy real-time video streaming with minimal latency!</span>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Footer */}
      <footer className="bg-slate-800 text-slate-300 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-sm">Built with WebRTC, Socket.IO, and React. Powered by modern web technologies.</p>
            <div className="mt-4 flex justify-center space-x-6 text-xs">
              <span>WebRTC P2P Streaming</span>
              <span>•</span>
              <span>Real-time Signaling</span>
              <span>•</span>
              <span>Cross-device Compatible</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
