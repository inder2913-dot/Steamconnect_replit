import { useState, useRef, useCallback } from 'react';

interface UseWebRTCReturn {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  startLocalStream: () => Promise<void>;
  stopLocalStream: () => void;
  createOffer: () => Promise<RTCSessionDescriptionInit>;
  createAnswer: () => Promise<RTCSessionDescriptionInit>;
  setRemoteDescription: (description: RTCSessionDescriptionInit) => Promise<void>;
  addIceCandidate: (candidate: RTCIceCandidateInit) => Promise<void>;
  cleanup: () => void;
}

export function useWebRTC(): UseWebRTCReturn {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);

  const createPeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      return peerConnectionRef.current;
    }

    const configuration: RTCConfiguration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    };

    const peerConnection = new RTCPeerConnection(configuration);
    peerConnectionRef.current = peerConnection;

    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        console.log('ICE candidate generated:', event.candidate);
        // Send ICE candidate via global function set by components
        const sendFunction = (window as any).sendIceCandidate;
        if (sendFunction) {
          sendFunction(event.candidate);
        } else {
          console.warn('No ICE candidate sender available');
        }
      }
    };

    // Handle remote stream
    peerConnection.ontrack = (event) => {
      console.log('🎥 Remote track received:', event);
      console.log('Track kind:', event.track.kind);
      console.log('Track readyState:', event.track.readyState);
      console.log('Track enabled:', event.track.enabled);
      console.log('Event streams:', event.streams);
      
      if (event.streams && event.streams.length > 0) {
        const [stream] = event.streams;
        console.log('📺 Setting remote stream from event.streams:', stream);
        console.log('Stream ID:', stream.id);
        console.log('Stream active:', stream.active);
        console.log('Stream tracks:', stream.getTracks().map(t => ({ kind: t.kind, enabled: t.enabled, readyState: t.readyState })));
        setRemoteStream(stream);
      } else {
        // Create a new stream from the track if no streams are provided
        console.log('📺 Creating new stream from track');
        const stream = new MediaStream([event.track]);
        console.log('Created stream ID:', stream.id);
        console.log('Created stream active:', stream.active);
        console.log('Created stream tracks:', stream.getTracks().map(t => ({ kind: t.kind, enabled: t.enabled, readyState: t.readyState })));
        setRemoteStream(stream);
      }
    };

    // Handle connection state changes
    peerConnection.onconnectionstatechange = () => {
      console.log('Connection state:', peerConnection.connectionState);
    };

    // Handle ICE connection state changes
    peerConnection.oniceconnectionstatechange = () => {
      console.log('ICE connection state:', peerConnection.iceConnectionState);
    };

    return peerConnection;
  }, []);

  const startLocalStream = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        },
        audio: true,
      });

      setLocalStream(stream);

      // Add tracks to peer connection
      const peerConnection = createPeerConnection();
      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });
    } catch (error) {
      console.error('Error accessing media devices:', error);
      throw error;
    }
  }, [createPeerConnection]);

  const stopLocalStream = useCallback(() => {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      setLocalStream(null);
    }
  }, [localStream]);

  const createOffer = useCallback(async () => {
    console.log('🔧 Creating offer...');
    const peerConnection = createPeerConnection();
    
    // Add local stream tracks if available
    if (localStream) {
      console.log('Adding local stream tracks to peer connection');
      localStream.getTracks().forEach((track) => {
        console.log('Adding track:', track.kind, track.enabled);
        peerConnection.addTrack(track, localStream);
      });
    } else {
      console.warn('No local stream available when creating offer');
    }

    console.log('Creating WebRTC offer...');
    const offer = await peerConnection.createOffer();
    console.log('Setting local description...');
    await peerConnection.setLocalDescription(offer);
    console.log('✅ Offer created successfully:', offer);
    return offer;
  }, [createPeerConnection, localStream]);

  const createAnswer = useCallback(async () => {
    console.log('🔧 Creating answer...');
    const peerConnection = createPeerConnection();
    
    // Add local stream tracks if available (for agent to send back video)
    if (localStream) {
      console.log('Adding local stream tracks to peer connection for answer');
      localStream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, localStream);
      });
    }
    
    console.log('Creating WebRTC answer...');
    const answer = await peerConnection.createAnswer();
    console.log('Setting local description for answer...');
    await peerConnection.setLocalDescription(answer);
    console.log('✅ Answer created successfully:', answer);
    return answer;
  }, [createPeerConnection, localStream]);

  const setRemoteDescription = useCallback(async (description: RTCSessionDescriptionInit) => {
    console.log('Setting remote description:', description);
    const peerConnection = createPeerConnection();
    await peerConnection.setRemoteDescription(description);
    console.log('Remote description set successfully');

    // Process queued ICE candidates
    while (iceCandidatesQueue.current.length > 0) {
      const candidate = iceCandidatesQueue.current.shift();
      if (candidate) {
        console.log('Processing queued ICE candidate');
        await peerConnection.addIceCandidate(candidate);
      }
    }
  }, [createPeerConnection]);

  const addIceCandidate = useCallback(async (candidate: RTCIceCandidateInit) => {
    const peerConnection = peerConnectionRef.current;
    
    if (!peerConnection) {
      // Queue the candidate if peer connection isn't ready
      iceCandidatesQueue.current.push(candidate);
      return;
    }

    if (peerConnection.remoteDescription) {
      await peerConnection.addIceCandidate(candidate);
    } else {
      // Queue the candidate if remote description isn't set yet
      iceCandidatesQueue.current.push(candidate);
    }
  }, []);

  const cleanup = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      setLocalStream(null);
    }
    setRemoteStream(null);
    iceCandidatesQueue.current = [];
  }, [localStream]);

  return {
    localStream,
    remoteStream,
    startLocalStream,
    stopLocalStream,
    createOffer,
    createAnswer,
    setRemoteDescription,
    addIceCandidate,
    cleanup,
  };
}
