import { useState, useRef, useCallback } from 'react';

interface UseWebRTCReturn {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  startLocalStream: (cameraMode?: 'front' | 'back') => Promise<void>;
  stopLocalStream: () => void;
  createOffer: () => Promise<RTCSessionDescriptionInit>;
  createAnswer: () => Promise<RTCSessionDescriptionInit>;
  setRemoteDescription: (description: RTCSessionDescriptionInit) => Promise<void>;
  addIceCandidate: (candidate: RTCIceCandidateInit) => Promise<void>;
  switchCamera: (newCameraMode: 'front' | 'back') => Promise<MediaStream>;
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
      console.log('Remote track received:', event);
      console.log('Event streams:', event.streams);
      console.log('Event track:', event.track);
      
      if (event.streams && event.streams.length > 0) {
        const [stream] = event.streams;
        console.log('Setting remote stream from event.streams:', stream);
        console.log('Stream tracks:', stream.getTracks());
        setRemoteStream(stream);
      } else {
        // Create a new stream from the track if no streams are provided
        console.log('Creating new stream from track');
        const stream = new MediaStream([event.track]);
        console.log('Created stream:', stream);
        console.log('Stream tracks:', stream.getTracks());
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

  const startLocalStream = useCallback(async (cameraMode: 'front' | 'back' = 'front') => {
    try {
      console.log(`📹 Requesting ${cameraMode} camera access...`);
      
      const facingMode = cameraMode === 'front' ? 'user' : 'environment';
      
      // Request camera with specific constraints that work reliably
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          facingMode: { ideal: facingMode },
          frameRate: { ideal: 30, min: 15 }
        },
        audio: true,
      });

      // Start with audio muted by default for privacy
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = false;
        console.log('📹 Audio track muted by default for privacy');
      }

      console.log('📹 Camera stream obtained:', stream);
      console.log('📹 Video tracks:', stream.getVideoTracks());
      console.log('📹 Video track enabled:', stream.getVideoTracks()[0]?.enabled);
      console.log('📹 Video track settings:', stream.getVideoTracks()[0]?.getSettings());

      // Ensure video track is enabled
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = true;
        console.log('📹 Video track forcibly enabled');
      }

      setLocalStream(stream);
      
      // Store stream globally for camera switching
      (window as any).localStream = stream;

      // Add tracks to peer connection
      const peerConnection = createPeerConnection();
      stream.getTracks().forEach((track) => {
        console.log('📹 Adding track to peer connection:', track.kind, track.enabled);
        peerConnection.addTrack(track, stream);
      });
      
      console.log('✅ Local stream setup complete');
    } catch (error) {
      console.error('❌ Error accessing media devices:', error);
      throw error;
    }
  }, [createPeerConnection]);

  // Switch camera function for existing connection
  const switchCamera = useCallback(async (newCameraMode: 'front' | 'back') => {
    try {
      console.log(`📹 Switching to ${newCameraMode} camera...`);
      
      const peerConnection = peerConnectionRef.current;
      if (!peerConnection) {
        throw new Error('No peer connection available');
      }
      
      // Stop current video tracks
      if (localStream) {
        localStream.getVideoTracks().forEach(track => {
          console.log('📹 Stopping video track');
          track.stop();
        });
      }
      
      // Get new video stream with specified camera
      const facingMode = newCameraMode === 'front' ? 'user' : 'environment';
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          facingMode: { ideal: facingMode },
          frameRate: { ideal: 30, min: 15 }
        }
      });
      
      const newVideoTrack = videoStream.getVideoTracks()[0];
      if (!newVideoTrack) {
        throw new Error('No video track in new stream');
      }
      
      console.log('📹 New video track obtained');
      
      // Replace video track in existing peer connection
      const senders = peerConnection.getSenders();
      const videoSender = senders.find(sender => sender.track?.kind === 'video');
      
      if (videoSender) {
        console.log('📹 Replacing video track in peer connection');
        await videoSender.replaceTrack(newVideoTrack);
      } else {
        console.log('📹 Adding new video track to peer connection');
        peerConnection.addTrack(newVideoTrack, videoStream);
      }
      
      // Update local stream with new video track
      if (localStream) {
        const audioTrack = localStream.getAudioTracks()[0];
        const newLocalStream = new MediaStream();
        
        if (audioTrack) {
          newLocalStream.addTrack(audioTrack);
        }
        newLocalStream.addTrack(newVideoTrack);
        
        setLocalStream(newLocalStream);
        (window as any).localStream = newLocalStream;
      }
      
      console.log('✅ Camera switched successfully');
      return videoStream;
      
    } catch (error) {
      console.error('❌ Failed to switch camera:', error);
      throw error;
    }
  }, [localStream]);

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
    console.log('Creating WebRTC answer...');
    const answer = await peerConnection.createAnswer();
    console.log('Setting local description for answer...');
    await peerConnection.setLocalDescription(answer);
    console.log('✅ Answer created successfully:', answer);
    return answer;
  }, [createPeerConnection]);

  const setRemoteDescription = useCallback(async (description: RTCSessionDescriptionInit) => {
    const peerConnection = createPeerConnection();
    await peerConnection.setRemoteDescription(description);

    // Process queued ICE candidates
    while (iceCandidatesQueue.current.length > 0) {
      const candidate = iceCandidatesQueue.current.shift();
      if (candidate) {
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
    switchCamera,
    cleanup,
  };
}
