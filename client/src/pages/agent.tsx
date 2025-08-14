import { useRef, useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { AnnotationCanvas, AnnotationData } from '@/components/annotation-canvas';
import { queryClient } from '@/lib/queryClient';
import { io, Socket } from 'socket.io-client';

export default function AgentPortal() {
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const compositeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [compositeStream, setCompositeStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [returnPeerConnection, setReturnPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [sessionNotes, setSessionNotes] = useState('');
  const [isVideoSessionActive, setIsVideoSessionActive] = useState(false);
  const [sessionTimer, setSessionTimer] = useState('00:00');
  const [isConnected, setIsConnected] = useState(false);
  const [sessionType, setSessionType] = useState('hardware');
  const [estimatedDuration, setEstimatedDuration] = useState('30');
  const [annotationTool, setAnnotationTool] = useState<'draw' | 'arrow' | 'erase'>('draw');
  const [annotationColor, setAnnotationColor] = useState('#ff0000');
  
  const { toast } = useToast();

  // Effect to set video source when remote stream changes
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      console.log('Agent: Setting remote video srcObject');
      remoteVideoRef.current.srcObject = remoteStream;
      
      // Start composite stream when we have the user's video
      startCompositeStream();
    }
  }, [remoteStream]);

  // Create composite stream that combines video + annotations
  const startCompositeStream = async () => {
    const canvas = compositeCanvasRef.current;
    const video = remoteVideoRef.current;
    
    if (!canvas || !video || !remoteStream) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    console.log('Agent: Starting composite stream with annotations');
    
    const renderFrame = () => {
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw video frame
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      
      // Copy annotations from the annotation canvas
      const annotationCanvas = document.querySelector('[data-testid="annotation-canvas-readonly"], [data-testid="annotation-canvas"]') as HTMLCanvasElement;
      if (annotationCanvas) {
        ctx.drawImage(annotationCanvas, 0, 0);
      }
      
      requestAnimationFrame(renderFrame);
    };
    
    // Wait for video to load before starting
    if (video.readyState >= 2) {
      renderFrame();
    } else {
      video.addEventListener('loadeddata', renderFrame, { once: true });
    }
    
    // Create stream from canvas
    const stream = canvas.captureStream(30); // 30 FPS
    setCompositeStream(stream);
    
    // Set up return peer connection to send this stream back to user
    setupReturnConnection(stream);
  };

  // Set up peer connection to send annotated stream back to user
  const setupReturnConnection = (stream: MediaStream) => {
    console.log('Agent: Setting up return peer connection with composite stream');
    
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    
    // Add the composite stream to peer connection
    stream.getTracks().forEach(track => {
      console.log('Agent: Adding track to return peer connection:', track.kind);
      pc.addTrack(track, stream);
    });
    
    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        console.log('Agent: Sending return ICE candidate');
        socket.emit('return-ice-candidate', { 
          sessionId: currentSession?.pin,
          candidate: event.candidate 
        });
      }
    };
    
    pc.onconnectionstatechange = () => {
      console.log('Agent: Return connection state:', pc.connectionState);
    };
    
    setReturnPeerConnection(pc);
    
    // Listen for answer from user
    if (socket) {
      socket.on('return-answer', async (data) => {
        console.log('Agent: Received return answer from user');
        try {
          await pc.setRemoteDescription(data.answer);
        } catch (error) {
          console.error('Agent: Error setting return answer:', error);
        }
      });
    }
  };

  // Send return offer to user
  const sendReturnOffer = async () => {
    if (!returnPeerConnection || !socket) {
      console.log('Agent: Cannot send return offer - missing requirements');
      return;
    }
    
    const sessionPin = currentSession?.pin;
    if (!sessionPin) {
      console.log('Agent: Cannot send return offer - no session pin');
      return;
    }
    
    console.log('Agent: Sending return offer to user for session:', sessionPin);
    
    try {
      const offer = await returnPeerConnection.createOffer();
      await returnPeerConnection.setLocalDescription(offer);
      
      socket.emit('return-offer', {
        sessionId: sessionPin,
        offer: offer
      });
      
      console.log('Agent: Return offer sent successfully');
    } catch (error) {
      console.error('Agent: Error creating return offer:', error);
    }
  };

  // Initialize socket connection
  useEffect(() => {
    const socketConnection = io();
    
    socketConnection.on('connect', () => {
      console.log('Agent connected to server');
      setIsConnected(true);
    });

    socketConnection.on('disconnect', () => {
      console.log('Agent disconnected from server');
      setIsConnected(false);
    });

    // General offer handler (backup - the main one is in sender-joined)
    socketConnection.on('offer', async (offer) => {
      console.log('Agent received offer from user (general handler)');
      if (peerConnection) {
        try {
          await peerConnection.setRemoteDescription(offer);
          const answer = await peerConnection.createAnswer();
          await peerConnection.setLocalDescription(answer);
          socketConnection.emit('answer', answer);
          console.log('Agent sent answer to user');
        } catch (error) {
          console.error('Agent error handling offer:', error);
        }
      } else {
        console.log('Agent: No peer connection ready for offer');
      }
    });

    socketConnection.on('ice-candidate', async (candidate) => {
      if (peerConnection) {
        await peerConnection.addIceCandidate(candidate);
        console.log('Agent added ICE candidate');
      }
    });

    // Listen for sender joining - exactly like simple-stream receiver
    socketConnection.on('sender-joined', () => {
      console.log('Sender joined, agent joining as receiver');
      if (!peerConnection) {
        const pc = createPeerConnection();
        setPeerConnection(pc);
        socketConnection.emit('join-as-receiver');
        
        // Set up offer handling for this peer connection - exactly like simple-stream
        socketConnection.on('offer', async (offer) => {
          console.log('Received offer from sender');
          try {
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log('Answer created and set, sending to sender');
            socketConnection.emit('answer', answer);
          } catch (err) {
            console.error('Error handling offer:', err);
          }
        });
      }
    });

    socketConnection.on('join-session', (data) => {
      console.log('Agent: User joined session', data);
      if (data.sessionId === currentSession?.pin && data.role === 'guest') {
        toast({
          title: 'User Connected',
          description: 'User has joined the session and is sharing their camera.'
        });
        setIsVideoSessionActive(true);
        
        // Send return offer to user when they join
        setTimeout(() => {
          console.log('Agent: Checking for return offer prerequisites...');
          console.log('- Composite stream:', !!compositeStream);
          console.log('- Return peer connection:', !!returnPeerConnection);
          console.log('- Current session:', !!currentSession);
          
          if (returnPeerConnection) {
            sendReturnOffer();
          } else {
            console.log('Agent: No return peer connection available, attempting to create one');
            // If composite stream exists but no return connection, set it up
            if (compositeStream) {
              setupReturnConnection(compositeStream);
              setTimeout(() => {
                if (returnPeerConnection) {
                  sendReturnOffer();
                }
              }, 1000);
            }
          }
        }, 2000); // Reduced timeout for faster response
      }
    });
    
    // Handle return stream signaling
    socketConnection.on('return-ice-candidate', async (data) => {
      if (returnPeerConnection && data.candidate) {
        await returnPeerConnection.addIceCandidate(data.candidate);
        console.log('Agent: Added return ICE candidate');
      }
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []); // Remove dependencies to prevent reconnections

  // Join as receiver - exactly like simple-stream
  const joinAsReceiver = async () => {
    try {
      console.log('Agent joining as receiver...');
      
      // Only create peer connection if we don't have one
      if (!peerConnection) {
        const pc = createPeerConnection();
        setPeerConnection(pc);

        if (socket) {
          socket.emit('join-as-receiver');
          console.log('Agent emitted join-as-receiver');
        }
      } else {
        console.log('Agent already has peer connection');
        if (socket) {
          socket.emit('join-as-receiver');
          console.log('Agent re-emitted join-as-receiver');
        }
      }

    } catch (error) {
      console.error('Error joining as receiver:', error);
    }
  };

  // Create peer connection with multiple STUN servers for better connectivity
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun.stunprotocol.org:3478' }
      ],
      iceCandidatePoolSize: 10
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', event.candidate);
        console.log('Agent sent ICE candidate');
      }
    };

    pc.ontrack = (event) => {
      console.log('Agent received remote stream from user');
      const stream = event.streams[0];
      setRemoteStream(stream);
      setIsVideoSessionActive(true);
      
      toast({
        title: 'Video Stream Connected',
        description: 'Now receiving user camera feed.'
      });
    };

    pc.onconnectionstatechange = () => {
      console.log('Agent connection state:', pc.connectionState);
      
      // Handle failed connections
      if (pc.connectionState === 'failed') {
        console.log('Agent connection failed, cleaning up...');
        setRemoteStream(null);
        setIsVideoSessionActive(false);
        setPeerConnection(null);
        
        toast({
          title: 'Connection Lost',
          description: 'Video connection failed. Please have the user rejoin.',
          variant: 'destructive'
        });
      } else if (pc.connectionState === 'connected') {
        console.log('Agent successfully connected to user');
      }
    };

    return pc;
  };

  // Fetch active sessions
  const { data: activeSessions = [] } = useQuery<any[]>({
    queryKey: ['/api/sessions'],
    refetchInterval: 5000,
  });

  // Create session mutation
  const createSessionMutation = useMutation({
    mutationFn: async (data: { sessionType: string; estimatedDuration: string }) => {
      const response = await fetch('/api/start-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'host' })
      });
      if (!response.ok) throw new Error('Failed to create session');
      return response.json();
    },
    onSuccess: (session) => {
      console.log('Agent: Session created, auto-joining...', session.pin);
      setCurrentSession(session);
      
      // Automatically join the session as agent
      if (socket) {
        socket.emit('join-session', {
          sessionId: session.pin,
          role: 'host',
          userId: 'agent-user'
        });
      }
      
      toast({
        title: 'PIN Generated Successfully',
        description: `Session PIN: ${session.pin}`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
    },
    onError: () => {
      toast({
        title: 'Error',
        description: 'Failed to generate PIN. Please try again.',
        variant: 'destructive'
      });
    }
  });

  // Session timer effect
  useEffect(() => {
    if (!currentSession || !isVideoSessionActive) return;

    const startTime = new Date();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime.getTime();
      const minutes = Math.floor(elapsed / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);
      setSessionTimer(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [currentSession, isVideoSessionActive]);

  const handleGeneratePin = () => {
    createSessionMutation.mutate({
      sessionType,
      estimatedDuration: estimatedDuration + ' minutes'
    });
  };

  const handleJoinExistingSession = (session: any) => {
    console.log('Agent joining existing session:', session.pin);
    setCurrentSession(session);
    if (socket) {
      socket.emit('join-session', {
        sessionId: session.pin,
        role: 'host',
        userId: 'agent-user'
      });
    }
    
    // Reset video session state to allow reconnection
    setIsVideoSessionActive(false);
    setRemoteStream(null);
    
    // Create new peer connection for this session
    if (peerConnection) {
      peerConnection.close();
    }
    
    const pc = createPeerConnection();
    setPeerConnection(pc);
  };

  const handleFreezeScreen = (frozen: boolean) => {
    if (currentSession && socket) {
      socket.emit('freeze-screen', {
        sessionId: currentSession.pin,
        frozen
      });
    }
  };

  // Send annotation to user via socket
  const handleAnnotation = (annotationData: AnnotationData) => {
    if (currentSession && socket) {
      socket.emit('annotation-draw', {
        sessionId: currentSession.pin,
        ...annotationData
      });
    }
  };

  // Clear all annotations
  const handleClearAnnotations = () => {
    if (currentSession && socket) {
      socket.emit('annotation-clear', {
        sessionId: currentSession.pin
      });
    }
  };

  const handleEndSession = () => {
    if (currentSession && socket) {
      socket.emit('end-session', {
        sessionId: currentSession.pin
      });
      
      setCurrentSession(null);
      setIsVideoSessionActive(false);
      setRemoteStream(null);
      if (peerConnection) {
        peerConnection.close();
        setPeerConnection(null);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 bg-gradient-to-br from-primary to-blue-600 rounded-lg flex items-center justify-center">
                  🎯
                </div>
                <h1 className="text-xl font-bold text-gray-900">AugVue Agent</h1>
              </div>
              <span className="text-sm text-gray-500">Support Agent Portal</span>
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                <span className="text-sm text-gray-600">
                  {isConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Dashboard Header */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Support Agent Dashboard</h2>
          <p className="text-gray-600">Generate PINs, manage sessions, and provide remote visual assistance</p>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Active Sessions</p>
                  <p className="text-2xl font-bold text-gray-900">{activeSessions.length}</p>
                </div>
                <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                  📹
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Connection Quality</p>
                  <p className="text-2xl font-bold text-gray-900">Good</p>
                </div>
                <div className="w-12 h-12 bg-green-500/10 rounded-lg flex items-center justify-center">
                  📶
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Current Session</p>
                  <p className="text-2xl font-bold text-gray-900">{sessionTimer}</p>
                </div>
                <div className="w-12 h-12 bg-blue-500/10 rounded-lg flex items-center justify-center">
                  ⏰
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Status</p>
                  <p className="text-2xl font-bold text-gray-900">Online</p>
                </div>
                <div className="w-12 h-12 bg-green-500/10 rounded-lg flex items-center justify-center">
                  ✅
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {!currentSession ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* PIN Generation Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Generate Session PIN
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                    ➕
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Session Type</label>
                  <Select value={sessionType} onValueChange={setSessionType}>
                    <SelectTrigger data-testid="session-type-select">
                      <SelectValue placeholder="Select session type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hardware">Hardware Troubleshooting</SelectItem>
                      <SelectItem value="printer">Printer Issues</SelectItem>
                      <SelectItem value="network">Network Configuration</SelectItem>
                      <SelectItem value="assembly">Assembly Line Support</SelectItem>
                      <SelectItem value="general">General Support</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Duration</label>
                  <Select value={estimatedDuration} onValueChange={setEstimatedDuration}>
                    <SelectTrigger data-testid="duration-select">
                      <SelectValue placeholder="Select duration" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15">15 minutes</SelectItem>
                      <SelectItem value="30">30 minutes</SelectItem>
                      <SelectItem value="45">45 minutes</SelectItem>
                      <SelectItem value="60">60 minutes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <Button 
                  onClick={handleGeneratePin}
                  disabled={createSessionMutation.isPending}
                  className="w-full"
                  data-testid="generate-pin-button"
                >
                  {createSessionMutation.isPending ? '⏳ Generating...' : '🔢 Generate PIN'}
                </Button>
                
                {currentSession && (
                  <div className="mt-4 p-4 bg-green-50 rounded-lg">
                    <div className="text-center">
                      <p className="text-sm text-green-700 mb-2">Session PIN Generated</p>
                      <p className="text-3xl font-bold text-green-800" data-testid="generated-pin">
                        {currentSession.pin}
                      </p>
                      <p className="text-xs text-green-600 mt-2">Share this PIN with the user</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Active Sessions */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Active Sessions</CardTitle>
              </CardHeader>
              <CardContent>
                {activeSessions.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="text-4xl mb-4">📋</div>
                    <p className="text-gray-500">No active sessions</p>
                    <p className="text-sm text-gray-400">Generate a PIN to start a new session</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeSessions.map((session: any) => (
                      <div key={session.pin} className="flex items-center justify-between p-4 border rounded-lg">
                        <div>
                          <p className="font-medium">PIN: {session.pin}</p>
                          <p className="text-sm text-gray-500">Status: {session.status}</p>
                        </div>
                        <div className="flex space-x-2">
                          <Button 
                            size="sm" 
                            onClick={() => handleJoinExistingSession(session)}
                            data-testid={`join-session-${session.pin}`}
                          >
                            🔗 Join
                          </Button>
                          <Button 
                            size="sm" 
                            variant="secondary"
                            onClick={joinAsReceiver}
                            data-testid="join-as-receiver-button"
                          >
                            📺 Join as Receiver
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Video Stream */}
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    Receiver (User Camera Stream)
                    <Badge variant="outline">PIN: {currentSession?.pin}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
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
                          {currentSession && (
                            <p className="text-sm mt-2 text-yellow-300">Waiting for user...</p>
                          )}
                        </div>
                      </div>
                    )}
                    {remoteStream && (
                      <div className="absolute top-4 left-4 bg-green-500 text-white px-3 py-2 rounded-full text-sm font-medium">
                        ● RECEIVING
                      </div>
                    )}
                    
                    {/* Annotation overlay */}
                    <AnnotationCanvas
                      width={640}
                      height={360}
                      isAdmin={true}
                      onAnnotation={handleAnnotation}
                      className="absolute top-0 left-0"
                    />
                  </div>
                  
                  {/* Hidden composite canvas for return stream */}
                  <canvas
                    ref={compositeCanvasRef}
                    width={640}
                    height={360}
                    className="hidden"
                    data-testid="composite-canvas"
                  />
                </CardContent>
              </Card>
            </div>

            {/* Controls */}
            <div className="space-y-6">
              {/* Annotation Tools */}
              <Card>
                <CardHeader>
                  <CardTitle>Annotation Tools</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-2">
                    <Button 
                      onClick={() => setAnnotationTool('draw')}
                      variant={annotationTool === 'draw' ? 'default' : 'outline'}
                      className="flex-1"
                      data-testid="draw-tool-button"
                    >
                      ✏️ Draw
                    </Button>
                    <Button 
                      onClick={() => setAnnotationTool('arrow')}
                      variant={annotationTool === 'arrow' ? 'default' : 'outline'}
                      className="flex-1"
                      data-testid="arrow-tool-button"
                    >
                      ↗️ Arrow
                    </Button>
                    <Button 
                      onClick={() => setAnnotationTool('erase')}
                      variant={annotationTool === 'erase' ? 'default' : 'outline'}
                      className="flex-1"
                      data-testid="erase-tool-button"
                    >
                      🧽 Erase
                    </Button>
                  </div>
                  
                  <div className="flex gap-2 items-center">
                    <span className="text-sm">Color:</span>
                    <div className="flex gap-1">
                      {['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ffffff'].map((color) => (
                        <button
                          key={color}
                          onClick={() => setAnnotationColor(color)}
                          className={`w-8 h-8 rounded border-2 ${annotationColor === color ? 'border-gray-800' : 'border-gray-300'}`}
                          style={{ backgroundColor: color }}
                          data-testid={`color-${color}`}
                        />
                      ))}
                    </div>
                  </div>
                  
                  <Button 
                    onClick={handleClearAnnotations} 
                    variant="outline" 
                    className="w-full"
                    data-testid="clear-annotations-button"
                  >
                    🗑️ Clear All Annotations
                  </Button>
                </CardContent>
              </Card>

              {/* Session Controls */}
              <Card>
                <CardHeader>
                  <CardTitle>Session Controls</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Button 
                    onClick={joinAsReceiver}
                    variant="default"
                    className="w-full mb-2"
                    data-testid="join-as-receiver-button"
                  >
                    📺 Join as Receiver
                  </Button>
                  
                  <Button 
                    onClick={handleEndSession} 
                    variant="destructive" 
                    className="w-full"
                    data-testid="end-session-button"
                  >
                    📞 End Session
                  </Button>
                </CardContent>
              </Card>

              {/* Session Notes */}
              <Card>
                <CardHeader>
                  <CardTitle>Session Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <Textarea
                    placeholder="Add notes about this support session..."
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    rows={6}
                    data-testid="session-notes"
                  />
                  <Button className="w-full mt-4" size="sm">
                    💾 Save Notes
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}