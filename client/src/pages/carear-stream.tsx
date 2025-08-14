import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { io, Socket } from 'socket.io-client';
import { Copy, Pencil, ArrowRight, Highlighter, Type, Undo2, Users, Video, VideoOff } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Annotation {
  id: string;
  type: 'arrow' | 'highlight' | 'draw' | 'text';
  x: number;
  y: number;
  data?: any;
  timestamp: number;
}

export default function CareARStream() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const annotationCanvasRef = useRef<HTMLCanvasElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [status, setStatus] = useState('Disconnected');
  const [userType, setUserType] = useState<'host' | 'guest' | null>(null);
  const [sessionPin, setSessionPin] = useState<string>('');
  const [joinPin, setJoinPin] = useState<string>('');
  const [connectedUsers, setConnectedUsers] = useState<{ hosts: number; guests: number }>({ hosts: 0, guests: 0 });
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [activeAnnotationTool, setActiveAnnotationTool] = useState<'arrow' | 'highlight' | 'draw' | 'text' | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const { toast } = useToast();

  // Generate random PIN
  const generatePin = () => {
    return Math.random().toString(36).substring(2, 6).toUpperCase();
  };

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

    socketConnection.on('annotation-update', (newAnnotations: Annotation[]) => {
      setAnnotations(newAnnotations);
      redrawAnnotations(newAnnotations);
    });

    socketConnection.on('session-ended', () => {
      toast({
        title: "Session Ended",
        description: "The host has ended the session.",
      });
      stopStreaming();
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, [toast]);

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

  // Start session as host
  const startHostSession = async () => {
    try {
      setUserType('host');
      setStatus('Starting camera...');
      const pin = generatePin();
      setSessionPin(pin);

      // Get user camera
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720 },
        audio: true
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
      setStatus('Session active - waiting for guest');

      if (socket) {
        socket.emit('join-as-host', pin);
        
        // Handle guest joining
        socket.on('guest-joined', async () => {
          console.log('Guest joined, creating offer');
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            console.log('Offer created and set, sending to guest');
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

      toast({
        title: "Session Started",
        description: `Session PIN: ${pin}`,
      });

    } catch (error) {
      console.error('Error starting session:', error);
      setStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  };

  // Join session as guest
  const joinGuestSession = async () => {
    if (!joinPin.trim()) {
      toast({
        title: "PIN Required",
        description: "Please enter a valid session PIN.",
        variant: "destructive"
      });
      return;
    }

    try {
      setUserType('guest');
      setStatus('Joining session...');

      // Create peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      if (socket) {
        socket.emit('join-as-guest', joinPin.toUpperCase());
        
        socket.on('offer', async (offer) => {
          console.log('Received offer from host');
          try {
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log('Answer created and set, sending to host');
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

        socket.on('invalid-pin', () => {
          toast({
            title: "Invalid PIN",
            description: "The session PIN you entered is not valid.",
            variant: "destructive"
          });
          setStatus('Invalid PIN');
          setUserType(null);
        });
      }

    } catch (error) {
      console.error('Error joining session:', error);
      setStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  };

  // Copy PIN to clipboard
  const copyPin = async () => {
    try {
      await navigator.clipboard.writeText(sessionPin);
      toast({
        title: "PIN Copied",
        description: "Session PIN copied to clipboard.",
      });
    } catch (err) {
      console.error('Failed to copy PIN:', err);
    }
  };

  // Toggle video
  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
        setVideoEnabled(track.enabled);
      });
    }
  };

  // Canvas annotation handling
  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!activeAnnotationTool || !socket) return;

    const canvas = annotationCanvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100; // Convert to percentage
    const y = ((event.clientY - rect.top) / rect.height) * 100;

    const annotation: Annotation = {
      id: Date.now().toString(),
      type: activeAnnotationTool,
      x,
      y,
      timestamp: Date.now()
    };

    const newAnnotations = [...annotations, annotation];
    setAnnotations(newAnnotations);
    socket.emit('annotation-add', annotation);
    redrawAnnotations(newAnnotations);
  };

  // Redraw annotations on canvas
  const redrawAnnotations = (annotationsToRender: Annotation[]) => {
    const canvas = annotationCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    annotationsToRender.forEach(annotation => {
      const x = (annotation.x / 100) * canvas.width;
      const y = (annotation.y / 100) * canvas.height;

      ctx.save();
      
      switch (annotation.type) {
        case 'arrow':
          ctx.strokeStyle = '#ff0000';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x - 20, y - 20);
          ctx.lineTo(x, y);
          ctx.lineTo(x - 15, y - 15);
          ctx.moveTo(x, y);
          ctx.lineTo(x - 15, y - 5);
          ctx.stroke();
          break;
          
        case 'highlight':
          ctx.fillStyle = 'rgba(255, 255, 0, 0.5)';
          ctx.beginPath();
          ctx.arc(x, y, 20, 0, 2 * Math.PI);
          ctx.fill();
          break;
          
        case 'draw':
          ctx.fillStyle = '#00ff00';
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, 2 * Math.PI);
          ctx.fill();
          break;
          
        case 'text':
          ctx.fillStyle = '#ffffff';
          ctx.font = '16px Arial';
          ctx.fillText('Note', x, y);
          break;
      }
      
      ctx.restore();
    });
  };

  // Undo last annotation
  const undoAnnotation = () => {
    if (annotations.length > 0 && socket) {
      const newAnnotations = annotations.slice(0, -1);
      setAnnotations(newAnnotations);
      socket.emit('annotation-undo');
      redrawAnnotations(newAnnotations);
    }
  };

  // End session
  const endSession = () => {
    if (socket && userType === 'host') {
      socket.emit('end-session');
    }
    stopStreaming();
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
    setSessionPin('');
    setJoinPin('');
    setAnnotations([]);
    setActiveAnnotationTool(null);
    setStatus('Disconnected');
  };

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <h1 className="text-2xl font-bold text-indigo-600">CareAR Remote Assist</h1>
              <Badge variant={isStreaming ? "default" : "secondary"}>
                {isStreaming ? 'ACTIVE SESSION' : 'NO SESSION'}
              </Badge>
            </div>
            
            <div className="flex items-center space-x-4">
              {sessionPin && (
                <Card className="px-4 py-2">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-medium">Session PIN:</span>
                    <Badge variant="outline" className="text-lg font-mono">
                      {sessionPin}
                    </Badge>
                    <Button size="sm" variant="ghost" onClick={copyPin}>
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              )}
              
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <Users className="h-4 w-4" />
                <span>{connectedUsers.hosts} hosts, {connectedUsers.guests} guests</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Main Video Area */}
        <div className="flex-1 relative">
          <div className="absolute inset-0 bg-black">
            {/* Local Video (Host) */}
            {userType === 'host' && (
              <div className="absolute top-4 right-4 w-64 h-48 bg-gray-900 rounded-lg overflow-hidden border-2 border-white shadow-lg z-10">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                  data-testid="local-video"
                />
                {!videoEnabled && (
                  <div className="absolute inset-0 bg-gray-800 flex items-center justify-center">
                    <VideoOff className="h-8 w-8 text-white" />
                  </div>
                )}
                <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white px-2 py-1 rounded text-xs">
                  You (Host)
                </div>
              </div>
            )}

            {/* Remote Video */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
              data-testid="remote-video"
            />

            {/* Annotation Canvas */}
            <canvas
              ref={annotationCanvasRef}
              className="absolute inset-0 w-full h-full cursor-crosshair"
              width={1920}
              height={1080}
              onClick={handleCanvasClick}
              style={{ display: activeAnnotationTool ? 'block' : 'none' }}
            />

            {/* No Stream Placeholder */}
            {!remoteStream && !localStream && (
              <div className="absolute inset-0 flex items-center justify-center text-white">
                <div className="text-center">
                  <Video className="h-24 w-24 mx-auto mb-4 text-gray-400" />
                  <h2 className="text-2xl font-semibold mb-2">No Active Stream</h2>
                  <p className="text-gray-300">
                    {userType === 'host' ? 'Waiting for guest to join...' : 'Join a session to start'}
                  </p>
                </div>
              </div>
            )}

            {/* Status Indicators */}
            {isStreaming && (
              <div className="absolute top-4 left-4 space-y-2">
                <Badge className="bg-red-500 text-white animate-pulse">
                  ● LIVE
                </Badge>
                <div className="bg-black bg-opacity-50 text-white px-3 py-2 rounded">
                  Status: {status}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Control Panel */}
        <div className="w-80 bg-white shadow-lg flex flex-col">
          {/* Session Controls */}
          <Card className="m-4">
            <CardHeader>
              <CardTitle className="text-lg">Session Control</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!userType && (
                <>
                  <Button 
                    onClick={startHostSession}
                    className="w-full"
                    size="lg"
                    data-testid="button-start-host"
                  >
                    Start as Host
                  </Button>
                  
                  <Separator />
                  
                  <div className="space-y-2">
                    <Input
                      placeholder="Enter Session PIN"
                      value={joinPin}
                      onChange={(e) => setJoinPin(e.target.value.toUpperCase())}
                      maxLength={4}
                      className="text-center font-mono text-lg"
                      data-testid="input-join-pin"
                    />
                    <Button 
                      onClick={joinGuestSession}
                      variant="secondary"
                      className="w-full"
                      size="lg"
                      data-testid="button-join-guest"
                    >
                      Join as Guest
                    </Button>
                  </div>
                </>
              )}

              {userType && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Role:</span>
                    <Badge variant={userType === 'host' ? 'default' : 'secondary'}>
                      {userType.toUpperCase()}
                    </Badge>
                  </div>
                  
                  {userType === 'host' && (
                    <Button 
                      onClick={toggleVideo}
                      variant="outline"
                      className="w-full"
                      data-testid="button-toggle-video"
                    >
                      {videoEnabled ? <Video className="h-4 w-4 mr-2" /> : <VideoOff className="h-4 w-4 mr-2" />}
                      {videoEnabled ? 'Turn Off Video' : 'Turn On Video'}
                    </Button>
                  )}
                  
                  <Button 
                    onClick={endSession}
                    variant="destructive"
                    className="w-full"
                    data-testid="button-end-session"
                  >
                    {userType === 'host' ? 'End Session' : 'Leave Session'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Annotation Tools */}
          {userType === 'host' && isStreaming && (
            <Card className="m-4 mt-0">
              <CardHeader>
                <CardTitle className="text-lg">Annotation Tools</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <Button 
                    variant={activeAnnotationTool === 'arrow' ? 'default' : 'outline'}
                    onClick={() => setActiveAnnotationTool(activeAnnotationTool === 'arrow' ? null : 'arrow')}
                    className="h-12"
                    data-testid="button-arrow-tool"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  
                  <Button 
                    variant={activeAnnotationTool === 'highlight' ? 'default' : 'outline'}
                    onClick={() => setActiveAnnotationTool(activeAnnotationTool === 'highlight' ? null : 'highlight')}
                    className="h-12"
                    data-testid="button-highlight-tool"
                  >
                    <Highlighter className="h-4 w-4" />
                  </Button>
                  
                  <Button 
                    variant={activeAnnotationTool === 'draw' ? 'default' : 'outline'}
                    onClick={() => setActiveAnnotationTool(activeAnnotationTool === 'draw' ? null : 'draw')}
                    className="h-12"
                    data-testid="button-draw-tool"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  
                  <Button 
                    variant={activeAnnotationTool === 'text' ? 'default' : 'outline'}
                    onClick={() => setActiveAnnotationTool(activeAnnotationTool === 'text' ? null : 'text')}
                    className="h-12"
                    data-testid="button-text-tool"
                  >
                    <Type className="h-4 w-4" />
                  </Button>
                </div>
                
                <Button 
                  onClick={undoAnnotation}
                  variant="outline"
                  className="w-full"
                  disabled={annotations.length === 0}
                  data-testid="button-undo"
                >
                  <Undo2 className="h-4 w-4 mr-2" />
                  Undo ({annotations.length})
                </Button>
                
                {activeAnnotationTool && (
                  <div className="bg-blue-50 p-3 rounded-lg">
                    <p className="text-sm text-blue-700">
                      Click on the video to add {activeAnnotationTool} annotations
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Instructions */}
          <Card className="m-4 mt-0 flex-1">
            <CardHeader>
              <CardTitle className="text-lg">Instructions</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-2">
              <div>
                <h4 className="font-medium mb-1">As Host:</h4>
                <ul className="list-disc list-inside space-y-1 text-gray-600">
                  <li>Click "Start as Host"</li>
                  <li>Share PIN with guest</li>
                  <li>Use annotation tools to guide</li>
                  <li>End session when complete</li>
                </ul>
              </div>
              
              <div>
                <h4 className="font-medium mb-1">As Guest:</h4>
                <ul className="list-disc list-inside space-y-1 text-gray-600">
                  <li>Enter 4-character PIN</li>
                  <li>Click "Join as Guest"</li>
                  <li>Follow host's guidance</li>
                  <li>Leave when assistance complete</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}