import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { io, Socket } from 'socket.io-client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { AnnotationCanvas } from '@/components/annotation-canvas';

export default function AgentPortal() {
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [status, setStatus] = useState('Disconnected');
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [isVideoSessionActive, setIsVideoSessionActive] = useState(false);
  const { toast } = useToast();

  // Initialize socket connection
  useEffect(() => {
    const socketConnection = io();
    
    socketConnection.on('connect', () => {
      console.log('Agent connected to server');
      setStatus('Connected to server');
    });

    socketConnection.on('disconnect', () => {
      console.log('Agent disconnected from server');
      setStatus('Disconnected');
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Create peer connection for receiving user stream
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' }
      ]
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', event.candidate);
      }
    };

    pc.ontrack = (event) => {
      console.log('Agent received remote stream from user');
      const stream = event.streams[0];
      setRemoteStream(stream);
      setIsVideoSessionActive(true);
      
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
      }
      
      toast({
        title: 'Video Stream Connected',
        description: 'Now receiving user camera feed.'
      });
    };

    pc.onconnectionstatechange = () => {
      console.log('Agent connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
      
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
        setStatus('Connected - receiving video');
      }
    };

    return pc;
  };

  // Join as receiver - simplified version
  const joinAsReceiver = async () => {
    try {
      console.log('Agent joining as receiver...');
      setStatus('Joining as receiver...');

      // Clean up existing connection
      if (peerConnection) {
        peerConnection.close();
        setPeerConnection(null);
      }
      setRemoteStream(null);
      setIsVideoSessionActive(false);

      // Create fresh peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      if (socket) {
        socket.emit('join-as-receiver');
        
        // Handle offers from senders
        socket.on('offer', async (offer) => {
          console.log('Agent received offer from user');
          try {
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log('Agent sent answer to user');
            socket.emit('answer', answer);
          } catch (err) {
            console.error('Agent error handling offer:', err);
          }
        });

        socket.on('ice-candidate', async (candidate) => {
          try {
            await pc.addIceCandidate(candidate);
          } catch (err) {
            console.error('Error adding ICE candidate:', err);
          }
        });
      }

    } catch (error) {
      console.error('Error joining as receiver:', error);
      setStatus('Error joining as receiver');
    }
  };

  // Handle annotation from canvas
  const handleAnnotation = (annotationData: any) => {
    if (socket && currentSession) {
      socket.emit('annotation-draw', {
        sessionId: currentSession.pin,
        ...annotationData
      });
      console.log('Sent annotation:', annotationData);
    }
  };

  // Handle clear annotations - add to agent page functionality
  const handleClearAnnotations = () => {
    if (socket && currentSession) {
      socket.emit('annotation-clear', {
        sessionId: currentSession.pin
      });
      console.log('Sent clear annotations command');
    }
  };

  // Fetch active sessions
  const { data: activeSessions = [] } = useQuery<any[]>({
    queryKey: ['/api/sessions'],
    refetchInterval: 5000,
  });

  // Create session mutation
  const createSessionMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/start-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'host' })
      });
      if (!response.ok) throw new Error('Failed to create session');
      return response.json();
    },
    onSuccess: (session) => {
      console.log('Agent: Session created', session.pin);
      setCurrentSession(session);
      
      // Join the session as host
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
    },
    onError: (error) => {
      toast({
        title: 'Error Creating Session',
        description: 'Failed to generate PIN. Please try again.',
        variant: 'destructive',
      });
    }
  });

  // Stop receiving
  const stopReceiving = () => {
    if (peerConnection) {
      peerConnection.close();
      setPeerConnection(null);
    }
    setRemoteStream(null);
    setIsVideoSessionActive(false);
    setStatus('Stopped');
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">AugVue Agent Portal</CardTitle>
            <p className="text-gray-600">Create sessions and provide remote assistance</p>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4 mb-4">
              <Badge variant={status.includes('Connected') ? 'default' : 'secondary'}>
                {status.includes('Connected') ? '✓ Connected' : '● ' + status}
              </Badge>
              {currentSession && (
                <Badge variant="outline">
                  PIN: {currentSession.pin}
                </Badge>
              )}
            </div>
            
            <div className="flex gap-4">
              <Button 
                onClick={() => createSessionMutation.mutate()}
                disabled={createSessionMutation.isPending}
                className="bg-blue-500 hover:bg-blue-600"
              >
                {createSessionMutation.isPending ? 'Creating...' : 'Generate New PIN'}
              </Button>
              
              <Button 
                onClick={joinAsReceiver}
                disabled={!socket}
                variant="outline"
              >
                Join as Receiver
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Video and Annotation */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* User Video Stream */}
          <Card>
            <CardHeader>
              <CardTitle>User Camera Feed</CardTitle>
            </CardHeader>
            <CardContent>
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
                      <p className="text-xl">Waiting for User</p>
                      <p className="text-sm mt-2">Share the PIN with the user</p>
                    </div>
                  </div>
                )}
                {remoteStream && (
                  <div className="absolute top-4 left-4 bg-green-500 text-white px-3 py-2 rounded-full text-sm font-medium">
                    ● RECEIVING
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Annotation Tools */}
          <Card>
            <CardHeader>
              <CardTitle>Annotation Tools</CardTitle>
            </CardHeader>
            <CardContent>
              {isVideoSessionActive && remoteStream ? (
                <>
                  <AnnotationCanvas
                    width={640}
                    height={360}
                    isAdmin={true}
                    onAnnotation={handleAnnotation}
                  />
                  <Button 
                    onClick={handleClearAnnotations}
                    variant="outline"
                    className="mt-4 w-full"
                  >
                    🗑️ Clear All Annotations
                  </Button>
                </>
              ) : (
                <div className="flex items-center justify-center h-64 bg-gray-100 rounded-lg">
                  <div className="text-center text-gray-500">
                    <div className="text-4xl mb-2">🎨</div>
                    <p>Annotation tools will appear when user connects</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Active Sessions */}
        <Card>
          <CardHeader>
            <CardTitle>Active Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            {activeSessions.length === 0 ? (
              <p className="text-gray-500">No active sessions</p>
            ) : (
              <div className="space-y-2">
                {activeSessions.map((session) => (
                  <div key={session.pin} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <span className="font-mono font-semibold">{session.pin}</span>
                      <span className="text-sm text-gray-500 ml-2">
                        Created: {new Date(session.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <Badge variant="outline">{session.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}