import { useState, useRef, useCallback, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';

interface UseWebRTCReturn {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isConnected: boolean;
  error: string | null;
  startSharing: (room: string, role: 'user' | 'admin', token?: string) => Promise<void>;
  stopSharing: () => void;
  joinRoom: (room: string, role: 'user' | 'admin', token?: string) => Promise<void>;
  leaveRoom: () => void;
}

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export function useWebRTC(): UseWebRTCReturn {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const socketRef = useRef<Socket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const currentRoomRef = useRef<string | null>(null);
  const currentRoleRef = useRef<'user' | 'admin' | null>(null);

  const cleanup = useCallback(() => {
    // Stop all tracks in local stream
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }

    // Close peer connection
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    // Disconnect socket
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    setRemoteStream(null);
    setIsConnected(false);
    setError(null);
    currentRoomRef.current = null;
    currentRoleRef.current = null;
  }, [localStream]);

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current && currentRoomRef.current) {
        socketRef.current.emit('ice-candidate', {
          room: currentRoomRef.current,
          candidate: event.candidate
        });
      }
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      setRemoteStream(stream);
      setIsConnected(true);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setIsConnected(true);
        setError(null);
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setIsConnected(false);
        if (pc.connectionState === 'failed') {
          setError('Connection failed. Please try again.');
        }
      }
    };

    return pc;
  }, []);

  const initializeSocket = useCallback(() => {
    console.log('Initializing socket connection...');
    const socket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling']
    });

    socket.on('connect', () => {
      console.log('Socket connected successfully to server');
      setError(null);
    });

    socket.on('disconnect', () => {
      console.log('Socket disconnected from server');
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      setError('Failed to connect to server');
    });

    socket.on('disconnect', () => {
      console.log('Socket disconnected');
      setIsConnected(false);
    });

    socket.on('error-msg', (message: string) => {
      setError(message);
    });

    socket.on('offer', async ({ sdp, from }) => {
      console.log(`Received offer from ${from}, current role: ${currentRoleRef.current}, SDP type: ${sdp?.type}`);
      
      // Only admin should process offers from users
      if (currentRoleRef.current !== 'admin') {
        console.log('Ignoring offer - not admin');
        return;
      }
      
      if (!peerConnectionRef.current) {
        console.log('Creating new peer connection for offer');
        peerConnectionRef.current = createPeerConnection();
      }
      
      try {
        console.log('Admin setting remote description and creating answer...');
        await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await peerConnectionRef.current.createAnswer();
        await peerConnectionRef.current.setLocalDescription(answer);
        
        if (socketRef.current && currentRoomRef.current) {
          console.log('Admin sending answer to room:', currentRoomRef.current);
          socketRef.current.emit('answer', {
            room: currentRoomRef.current,
            sdp: answer
          });
        }
      } catch (err) {
        console.error('Error handling offer:', err);
        setError('Failed to process offer');
      }
    });

    socket.on('answer', async ({ sdp, from }) => {
      console.log(`Received answer from ${from}, current role: ${currentRoleRef.current}, SDP type: ${sdp?.type}`);
      
      // Only user should process answers from admin
      if (currentRoleRef.current !== 'user') {
        console.log('Ignoring answer - not user');
        return;
      }
      
      if (peerConnectionRef.current) {
        try {
          console.log('User setting remote description from admin answer...');
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
          console.log('Answer processed successfully - connection should be established');
          setIsConnected(true);
        } catch (err) {
          console.error('Error handling answer:', err);
          setError('Failed to process answer');
        }
      } else {
        console.warn('No peer connection available for answer');
      }
    });

    socket.on('ice-candidate', async ({ candidate }) => {
      if (peerConnectionRef.current) {
        try {
          await peerConnectionRef.current.addIceCandidate(candidate);
        } catch (err) {
          console.error('Error adding ICE candidate:', err);
        }
      }
    });

    socket.on('peer-joined', ({ role }) => {
      console.log(`Peer joined: ${role}, current role: ${currentRoleRef.current}`);
      // If admin joins and user is already sharing, trigger offer creation
      if (currentRoleRef.current === 'user' && role === 'admin' && localStream && peerConnectionRef.current) {
        console.log('User creating offer for admin...');
        setTimeout(async () => {
          try {
            console.log('Creating offer with tracks:', localStream.getTracks().length);
            const offer = await peerConnectionRef.current!.createOffer({ 
              offerToReceiveVideo: false, 
              offerToReceiveAudio: false 
            });
            await peerConnectionRef.current!.setLocalDescription(offer);
            console.log('Sending offer to admin:', offer.type);
            socketRef.current!.emit('offer', { room: currentRoomRef.current, sdp: offer });
          } catch (err) {
            console.error('Error creating offer for new peer:', err);
          }
        }, 500);
      }
    });

    socket.on('peer-left', ({ role }) => {
      console.log(`Peer left: ${role}`);
      setRemoteStream(null);
      setIsConnected(false);
    });

    return socket;
  }, [createPeerConnection]);

  const startSharing = useCallback(async (room: string, role: 'user' | 'admin', token?: string) => {
    console.log(`startSharing called: room=${room}, role=${role}, token=${token ? 'provided' : 'none'}`);
    try {
      setError(null);
      
      // Get user media for user role
      if (role === 'user') {
        console.log('Requesting camera access for user...');
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: true, 
          audio: false 
        });
        console.log('Camera access granted, stream obtained:', stream);
        console.log('Stream tracks:', stream.getTracks().map(t => ({ kind: t.kind, enabled: t.enabled, readyState: t.readyState })));
        setLocalStream(stream);

        // Initialize socket and peer connection
        socketRef.current = initializeSocket();
        peerConnectionRef.current = createPeerConnection();

        // Add tracks to peer connection
        stream.getTracks().forEach(track => {
          if (peerConnectionRef.current) {
            peerConnectionRef.current.addTrack(track, stream);
          }
        });

        // Join room
        currentRoomRef.current = room;
        currentRoleRef.current = role;
        
        console.log(`About to emit join event: room=${room}, role=${role}, token=${token ? 'provided' : 'none'}`);
        console.log('Socket connection state:', socketRef.current?.connected);
        
        // Add socket event listeners for debugging
        socketRef.current.on('error-msg', (msg) => {
          console.error('Socket error received:', msg);
          setError(msg);
        });
        
        socketRef.current.on('peer-joined', (data) => {
          console.log('Peer joined event received:', data);
        });
        
        // Listen for admin requests for offer
        socketRef.current.on('request-offer', () => {
          console.log('Admin requesting offer, sending new offer');
          if (peerConnectionRef.current && localStream) {
            setTimeout(async () => {
              try {
                const offer = await peerConnectionRef.current!.createOffer({ 
                  offerToReceiveVideo: false, 
                  offerToReceiveAudio: false 
                });
                await peerConnectionRef.current!.setLocalDescription(offer);
                socketRef.current!.emit('offer', { room, sdp: offer });
              } catch (err) {
                console.error('Error creating requested offer:', err);
              }
            }, 100);
          }
        });
        
        socketRef.current.on('join-success', (data) => {
          console.log('Successfully joined room:', data);
          setIsConnected(true);
        });

        socketRef.current.on('connect', () => {
          console.log('Socket connected, emitting join...');
        });

        socketRef.current.on('connect_error', (error) => {
          console.error('Socket connection error:', error);
          setError('Connection failed');
        });
        
        console.log('Emitting join event now...');
        socketRef.current.emit('join', { room, role, token });
        console.log('Join event emitted successfully');
        
        // Add timeout to check if join was successful
        setTimeout(() => {
          if (!isConnected) {
            console.error('Join timeout - no response from server');
            setError('Failed to join room - check connection');
          }
        }, 5000);

        // Don't create offer immediately - wait for admin to join first
      }
    } catch (err) {
      console.error('Error starting sharing:', err);
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to access camera or start sharing');
      }
      cleanup();
    }
  }, [cleanup, createPeerConnection, initializeSocket]);

  const joinRoom = useCallback(async (room: string, role: 'user' | 'admin', token?: string) => {
    try {
      setError(null);
      
      // Always initialize socket and peer connection first for both roles
      socketRef.current = initializeSocket();
      peerConnectionRef.current = createPeerConnection();

      currentRoomRef.current = room;
      currentRoleRef.current = role;
      
      console.log(`${role} joining room: ${room}`);
      
      // Add event listeners
      socketRef.current.on('error-msg', (msg) => {
        console.error('Socket error received:', msg);
        setError(msg);
      });
      
      socketRef.current.on('join-success', (data) => {
        console.log('Successfully joined room:', data);
        setIsConnected(true);
      });
      
      // For admin: listen for user offers  
      if (role === 'admin') {
        socketRef.current.on('peer-joined', ({ role: peerRole }) => {
          console.log(`Peer joined: ${peerRole}`);
          if (peerRole === 'user') {
            // Request user to send offer
            console.log('Requesting offer from user');
            socketRef.current?.emit('request-offer', { room });
          }
        });
      }
      
      socketRef.current.emit('join', { room, role, token });
    } catch (err) {
      console.error('Error joining room:', err);
      setError('Failed to join room');
    }
  }, [createPeerConnection, initializeSocket]);

  const stopSharing = useCallback(() => {
    cleanup();
  }, [cleanup]);

  const leaveRoom = useCallback(() => {
    cleanup();
  }, [cleanup]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    localStream,
    remoteStream,
    isConnected,
    error,
    startSharing,
    stopSharing,
    joinRoom,
    leaveRoom
  };
}
