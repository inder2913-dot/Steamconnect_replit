import { useRef, useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { queryClient } from '@/lib/queryClient';
import { io, Socket } from 'socket.io-client';

export default function AgentPortal() {
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [status, setStatus] = useState('Disconnected');
  const [isReceiving, setIsReceiving] = useState(false);
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [sessionNotes, setSessionNotes] = useState('');
  const [isVideoSessionActive, setIsVideoSessionActive] = useState(false);
  const [sessionTimer, setSessionTimer] = useState('00:00');
  const [isConnected, setIsConnected] = useState(false);
  const [sessionType, setSessionType] = useState('hardware');
  const [estimatedDuration, setEstimatedDuration] = useState('30');
  
  const { toast } = useToast();

  // Fetch sessions
  const { data: sessions = [] } = useQuery({
    queryKey: ['/api/sessions'],
    refetchInterval: 5000
  });

  // Start session mutation
  const startSessionMutation = useMutation({
    mutationFn: async (sessionData: { sessionType: string; estimatedDuration: string }) => {
      const response = await fetch('/api/start-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sessionData)
      });
      if (!response.ok) throw new Error('Failed to start session');
      return response.json();
    },
    onSuccess: (data) => {
      setCurrentSession(data);
      setIsVideoSessionActive(true);
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
      toast({
        title: "Session Started",
        description: `PIN: ${data.pin} - Share this with the user`
      });

      // Join the session as host
      if (socket) {
        socket.emit('join-session', {
          sessionId: data.pin,
          role: 'host',
          userId: 'agent-user'
        });
        console.log('Agent joined session as host, PIN:', data.pin);
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to start session",
        variant: "destructive"
      });
    }
  });

  // End session mutation
  const endSessionMutation = useMutation({
    mutationFn: async (pin: string) => {
      const response = await fetch(`/api/end-session/${pin}`, {
        method: 'POST'
      });
      if (!response.ok) throw new Error('Failed to end session');
      return response.json();
    },
    onSuccess: () => {
      setCurrentSession(null);
      setIsVideoSessionActive(false);
      setSessionNotes('');
      setSessionTimer('00:00');
      stopReceiving();
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
      toast({
        title: "Session Ended",
        description: "Session has been successfully ended"
      });
    }
  });

  // Initialize socket connection - exactly like simple-stream
  useEffect(() => {
    const socketConnection = io();
    
    socketConnection.on('connect', () => {
      console.log('Agent connected to server');
      setStatus('Connected to server');
      setIsConnected(true);
    });

    socketConnection.on('disconnect', () => {
      console.log('Agent disconnected from server');
      setStatus('Disconnected');
      setIsConnected(false);
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Create peer connection - exactly like simple-stream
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
      console.log('Agent received remote stream');
      const stream = event.streams[0];
      setRemoteStream(stream);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Agent connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
    };

    return pc;
  };

  // Join as receiver - exactly like simple-stream
  const joinAsReceiver = async () => {
    try {
      setStatus('Joining as receiver...');
      setIsReceiving(true);

      // Create peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      if (socket) {
        socket.emit('join-as-receiver');
        
        socket.on('offer', async (offer) => {
          console.log('Agent received offer from sender');
          try {
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log('Agent answer created and set, sending to sender');
            socket.emit('answer', answer);
            setStatus('Connected - receiving video');
          } catch (err) {
            console.error('Agent error handling offer:', err);
            setStatus('Error handling offer: ' + err);
          }
        });

        socket.on('ice-candidate', async (candidate) => {
          try {
            await pc.addIceCandidate(candidate);
            console.log('Agent added ICE candidate');
          } catch (err) {
            console.error('Agent error adding ICE candidate:', err);
          }
        });
      }

    } catch (error) {
      console.error('Agent error joining as receiver:', error);
      setStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  };

  // Stop receiving
  const stopReceiving = () => {
    if (peerConnection) {
      peerConnection.close();
      setPeerConnection(null);
    }
    setRemoteStream(null);
    setIsReceiving(false);
    setStatus('Stopped');
  };

  // Auto-join when there are active sessions
  useEffect(() => {
    if (sessions.length > 0 && !isReceiving && socket && status !== 'Disconnected') {
      console.log('Agent auto-joining as receiver for active session');
      joinAsReceiver();
    }
  }, [sessions.length, isReceiving, socket, status]);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">CareAR Agent Portal</h1>
            <p className="text-gray-600">Remote assistance management dashboard</p>
          </div>
          <div className="flex items-center space-x-4">
            <Badge variant={isConnected ? 'default' : 'secondary'}>
              {isConnected ? 'Connected' : 'Connecting...'}
            </Badge>
            {isVideoSessionActive && (
              <Badge variant="outline" className="animate-pulse">
                Session Active • {sessionTimer}
              </Badge>
            )}
          </div>
        </div>

        {/* Session Management */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Start New Session */}
          <Card>
            <CardHeader>
              <CardTitle>Start New Session</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Session Type</label>
                <Select value={sessionType} onValueChange={setSessionType}>
                  <SelectTrigger data-testid="session-type-select">
                    <SelectValue placeholder="Select session type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hardware">Hardware Support</SelectItem>
                    <SelectItem value="software">Software Support</SelectItem>
                    <SelectItem value="training">Training Session</SelectItem>
                    <SelectItem value="troubleshooting">Troubleshooting</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Estimated Duration (minutes)</label>
                <Select value={estimatedDuration} onValueChange={setEstimatedDuration}>
                  <SelectTrigger data-testid="duration-select">
                    <SelectValue placeholder="Select duration" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="15">15 minutes</SelectItem>
                    <SelectItem value="30">30 minutes</SelectItem>
                    <SelectItem value="45">45 minutes</SelectItem>
                    <SelectItem value="60">1 hour</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button 
                onClick={() => startSessionMutation.mutate({ sessionType, estimatedDuration })}
                disabled={startSessionMutation.isPending || isVideoSessionActive}
                className="w-full bg-primary hover:bg-primary/90"
                data-testid="start-session-button"
              >
                {startSessionMutation.isPending ? 'Starting...' : 'Generate PIN & Start Session'}
              </Button>

              {currentSession && (
                <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-800 mb-2">
                      PIN: {currentSession.pin}
                    </div>
                    <p className="text-sm text-green-600">
                      Share this PIN with the user to connect
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Sessions */}
          <Card>
            <CardHeader>
              <CardTitle>Active Sessions ({sessions.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <div className="text-4xl mb-2">📱</div>
                  <p>No active sessions</p>
                  <p className="text-xs">Start a session to generate a PIN</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sessions.map((session: any) => (
                    <div key={session.pin} className="flex items-center justify-between p-3 border rounded-lg bg-white">
                      <div>
                        <div className="font-medium">PIN: {session.pin}</div>
                        <div className="text-xs text-gray-500">
                          Created: {new Date(session.createdAt).toLocaleTimeString()}
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Badge variant="outline" className="text-xs">
                          {session.status}
                        </Badge>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => endSessionMutation.mutate(session.pin)}
                          disabled={endSessionMutation.isPending}
                          data-testid={`end-session-${session.pin}`}
                        >
                          End
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Video Stream */}
        <Card>
          <CardHeader>
            <CardTitle>Remote Video Stream</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                controls={false}
                className="w-full h-full object-cover"
                data-testid="remote-video"
              />
              {!remoteStream && (
                <div className="absolute inset-0 flex items-center justify-center text-white">
                  <div className="text-center">
                    <div className="text-6xl mb-4">📺</div>
                    <p className="text-xl">Waiting for user video...</p>
                    <p className="text-sm mt-2 text-gray-300">
                      {sessions.length > 0 ? 'User should start streaming now' : 'No active sessions'}
                    </p>
                  </div>
                </div>
              )}
              {remoteStream && (
                <div className="absolute top-4 right-4 bg-green-500 text-white px-3 py-2 rounded-full text-sm font-medium">
                  ● RECEIVING
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Session Notes */}
        {isVideoSessionActive && (
          <Card>
            <CardHeader>
              <CardTitle>Session Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder="Add notes about this session..."
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                className="min-h-[100px]"
                data-testid="session-notes"
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}