import { useRef, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { io, Socket } from 'socket.io-client';

export default function CareARStream() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [userType, setUserType] = useState<'sender' | 'receiver' | null>(null);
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

  // Effect to set video source when streams change
  useEffect(() => {
    if (localStream && localVideoRef.current) {
      console.log('CareAR: Setting local video srcObject');
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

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
      console.log('CareAR received remote stream');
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

  // Start streaming (sender) - exactly like simple-stream
  const startStreaming = async () => {
    try {
      setUserType('sender');
      setStatus('Starting stream...');

      // Get user media
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false
      });

      setLocalStream(stream);

      // Create peer connection and add stream
      const pc = createPeerConnection();
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });
      setPeerConnection(pc);

      if (socket) {
        socket.emit('join-as-sender');
        
        // Handle receiver joining
        socket.on('receiver-joined', async () => {
          console.log('CareAR: Receiver joined, creating offer');
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            console.log('CareAR: Offer created and set, sending to receiver');
            socket.emit('offer', offer);
            setStatus('Connected - streaming video');
          } catch (err) {
            console.error('CareAR error creating offer:', err);
          }
        });

        socket.on('answer', async (answer) => {
          await pc.setRemoteDescription(answer);
          console.log('CareAR: Connected - streaming video');
          setStatus('Connected - streaming video');
        });

        socket.on('ice-candidate', async (candidate) => {
          await pc.addIceCandidate(candidate);
        });
      }

    } catch (error) {
      console.error('CareAR error starting stream:', error);
      setStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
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
    setUserType(null);
    setStatus('Stopped');
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold text-gray-900">CareAR Troubleshooting</h1>
          <p className="text-gray-600">
            PIN: {currentSession?.pin || 'No Active Session'} | Status: {status} | Role: {userType || 'None'}
          </p>
        </div>

        {/* Video Grid - Both Sender and Receiver */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Sender Video */}
          <Card>
            <CardHeader>
              <CardTitle>Sender (Your Camera)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                  data-testid="local-video"
                />
                {!localStream && (
                  <div className="absolute inset-0 flex items-center justify-center text-white">
                    <div className="text-center">
                      <div className="text-6xl mb-4">📹</div>
                      <p className="text-xl">Your Camera</p>
                    </div>
                  </div>
                )}
                {localStream && (
                  <div className="absolute top-4 right-4 bg-red-500 text-white px-3 py-2 rounded-full text-sm font-medium animate-pulse">
                    ● LIVE
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Receiver Video */}
          <Card>
            <CardHeader>
              <CardTitle>Receiver (Remote Stream)</CardTitle>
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
                      <p className="text-xl">Received Stream</p>
                      {currentSession && userType === 'receiver' ? (
                        <p className="text-sm mt-2 text-yellow-300">Waiting for sender...</p>
                      ) : currentSession && !userType ? (
                        <p className="text-sm mt-2 text-blue-300">Click a button to start</p>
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
            </CardContent>
          </Card>
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* CareAR Controls */}
          <Card>
            <CardHeader>
              <CardTitle>CareAR Controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Button 
                  onClick={startStreaming}
                  disabled={userType !== null || !currentSession}
                  className="flex-1"
                  data-testid="start-streaming-button"
                >
                  📹 Start Streaming (Sender)
                </Button>
                <Button 
                  onClick={joinAsReceiver}
                  disabled={userType !== null || !currentSession}
                  variant="secondary"
                  className="flex-1"
                  data-testid="join-as-receiver-button"
                >
                  📺 Join as Receiver
                </Button>
              </div>
              <Button 
                onClick={stopStreaming}
                disabled={userType === null}
                variant="destructive"
                className="w-full"
                data-testid="stop-button"
              >
                Stop
              </Button>
              {!currentSession && (
                <p className="text-sm text-gray-500 text-center">
                  No active session found. Agent must generate a PIN first.
                </p>
              )}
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
  );
}