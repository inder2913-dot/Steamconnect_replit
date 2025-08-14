import { useRef, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { io, Socket } from 'socket.io-client';

export default function CareARStream() {
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [userType, setUserType] = useState<'receiver' | null>(null);
  const [status, setStatus] = useState('Ready');
  const [sessionNotes, setSessionNotes] = useState('');
  
  // Fetch active sessions to get current PIN
  const { data: activeSessions = [] } = useQuery<any[]>({
    queryKey: ['/api/sessions'],
    refetchInterval: 5000,
  });
  
  const currentSession = activeSessions[0]; // Get the most recent active session

  // Initialize socket connection
  useEffect(() => {
    const socketConnection = io();
    
    socketConnection.on('connect', () => {
      console.log('CareAR connected to server');
      setStatus('Connected to server');
    });

    socketConnection.on('disconnect', () => {
      console.log('CareAR disconnected from server');
      setStatus('Disconnected from server');
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Effect to set video source when remote stream changes
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      console.log('CareAR: Setting remote video srcObject');
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Create peer connection
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', event.candidate);
        console.log('CareAR sent ICE candidate');
      }
    };

    pc.ontrack = (event) => {
      console.log('CareAR received remote stream from user');
      const stream = event.streams[0];
      setRemoteStream(stream);
      setStatus('Connected - receiving video');
    };

    pc.onconnectionstatechange = () => {
      console.log('CareAR connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
    };

    return pc;
  };

  // Join as receiver - exactly like simple-stream
  const joinAsReceiver = async () => {
    try {
      setUserType('receiver');
      setStatus('Joining as receiver...');

      // Create peer connection
      const pc = createPeerConnection();
      setPeerConnection(pc);

      if (socket) {
        socket.emit('join-as-receiver');
        
        socket.on('offer', async (offer) => {
          console.log('CareAR received offer from sender');
          try {
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log('CareAR answer created and set, sending to sender');
            socket.emit('answer', answer);
            setStatus('Connected - receiving video');
          } catch (err) {
            console.error('CareAR error handling offer:', err);
            setStatus('Error handling offer: ' + err);
          }
        });

        socket.on('ice-candidate', async (candidate) => {
          await pc.addIceCandidate(candidate);
        });
      }

    } catch (error) {
      console.error('CareAR error joining as receiver:', error);
      setStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  };

  // Save notes
  const handleSaveNotes = () => {
    console.log('Saving session notes:', sessionNotes);
    setStatus('Notes saved');
  };

  // End session
  const handleEndSession = () => {
    if (peerConnection) {
      peerConnection.close();
      setPeerConnection(null);
    }
    setRemoteStream(null);
    setUserType(null);
    setStatus('Session ended');
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Video Stream */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Receiver (User Camera Stream)
                  <div className="text-sm font-mono bg-gray-100 px-2 py-1 rounded">
                    PIN: {currentSession?.pin || 'No Active Session'}
                  </div>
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
                        {currentSession && userType === 'receiver' ? (
                          <p className="text-sm mt-2 text-yellow-300">Waiting for user...</p>
                        ) : currentSession && !userType ? (
                          <p className="text-sm mt-2 text-blue-300">Click "Join as Receiver" to start</p>
                        ) : (
                          <p className="text-sm mt-2 text-gray-400">No active session</p>
                        )}
                      </div>
                    </div>
                  )}
                  {remoteStream && (
                    <div className="absolute top-4 left-4 bg-green-500 text-white px-3 py-2 rounded-full text-sm font-medium">
                      ● RECEIVING
                    </div>
                  )}
                </div>
                
                <div className="mt-4 text-center">
                  <p className="text-lg font-medium">Status: {status}</p>
                  <p className="text-sm text-gray-600">Role: {userType || 'None'}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Controls */}
          <div className="space-y-6">
            {/* Session Controls */}
            <Card>
              <CardHeader>
                <CardTitle>Session Controls</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Button 
                  onClick={joinAsReceiver}
                  disabled={userType !== null || !currentSession}
                  className="w-full"
                  data-testid="join-as-receiver-button"
                >
                  📺 Join as Receiver
                </Button>
                {!currentSession && (
                  <p className="text-sm text-gray-500 text-center">
                    No active session found. Agent must generate a PIN first.
                  </p>
                )}
                
                <Button 
                  onClick={handleEndSession}
                  disabled={userType === null}
                  variant="destructive"
                  className="w-full"
                  data-testid="end-session-button"
                >
                  End Session
                </Button>
              </CardContent>
            </Card>

            {/* Session Notes */}
            <Card>
              <CardHeader>
                <CardTitle>Session Notes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder="Add notes about this support session..."
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  className="min-h-[120px]"
                  data-testid="session-notes"
                />
                
                <Button 
                  onClick={handleSaveNotes}
                  className="w-full"
                  data-testid="save-notes-button"
                >
                  📝 Save Notes
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}