import { useRef, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { io, Socket } from 'socket.io-client';

export default function AgentPortal() {
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [status, setStatus] = useState('Disconnected');
  const [isReceiving, setIsReceiving] = useState(false);

  // Fetch sessions
  const { data: sessions = [] } = useQuery({
    queryKey: ['/api/sessions'],
    refetchInterval: 5000
  });

  // Initialize socket connection - exactly like simple-stream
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
            <h1 className="text-3xl font-bold">Agent Portal</h1>
            <p className="text-gray-600">Remote assistance video receiver</p>
          </div>
          <div className="flex items-center space-x-4">
            <Badge variant={status !== 'Disconnected' ? 'default' : 'secondary'}>
              {status !== 'Disconnected' ? 'Connected' : 'Connecting...'}
            </Badge>
          </div>
        </div>

        {/* Active Sessions */}
        <Card>
          <CardHeader>
            <CardTitle>Active Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            {sessions.length === 0 ? (
              <p className="text-center text-gray-500 py-8">
                No active sessions. Waiting for users to connect...
              </p>
            ) : (
              <div className="space-y-2">
                {sessions.map((session: any) => (
                  <div key={session.pin} className="flex items-center justify-between p-4 border rounded-lg">
                    <div>
                      <div className="font-medium">Session PIN: {session.pin}</div>
                      <div className="text-sm text-gray-500">
                        Status: {session.status} • Created: {new Date(session.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                    <Badge variant="outline">Active</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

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

        {/* Controls */}
        <Card>
          <CardHeader>
            <CardTitle>Agent Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button 
                onClick={joinAsReceiver}
                disabled={isReceiving || status === 'Disconnected'}
                className="flex-1"
                data-testid="join-receiver-button"
              >
                📺 Join as Receiver
              </Button>
              <Button 
                onClick={stopReceiving}
                variant="destructive"
                disabled={!isReceiving}
                className="flex-1"
                data-testid="stop-receiving-button"
              >
                Stop Receiving
              </Button>
            </div>
            <div className="text-center text-sm text-gray-600">
              <p>Status: {status}</p>
              <p>Sessions: {sessions.length} active</p>
              <p>Receiving: {isReceiving ? 'Yes' : 'No'}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}