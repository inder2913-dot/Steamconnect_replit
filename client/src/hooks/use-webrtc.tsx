import { useRef, useCallback, useEffect, useState } from 'react';

interface UseWebRTCOptions {
  sessionId: string;
  role: 'admin' | 'user';
  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  sendMessage?: (message: any) => void;
}

export function useWebRTC({ sessionId, role, onRemoteStream, onConnectionStateChange, sendMessage }: UseWebRTCOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>('new');
  
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const createPeerConnection = useCallback(() => {
    const config: RTCConfiguration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    const pc = new RTCPeerConnection(config);
    peerConnectionRef.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && sendMessage) {
        sendMessage({
          type: 'webrtc-signal',
          data: {
            type: 'ice-candidate',
            candidate: event.candidate
          }
        });
      }
    };

    pc.ontrack = (event) => {
      console.log('🎥 ONTRACK EVENT FIRED!', event);
      console.log('Track kind:', event.track.kind, 'enabled:', event.track.enabled);
      console.log('Streams count:', event.streams.length);
      
      const [stream] = event.streams;
      console.log('Remote stream received:', {
        id: stream.id,
        active: stream.active,
        tracks: stream.getTracks().length
      });
      
      setRemoteStream(stream);
      console.log('✅ Remote stream set in state');
      
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
        console.log('✅ Remote video element updated');
        
        // Ensure video plays
        remoteVideoRef.current.play().catch(err => {
          console.warn('Video autoplay blocked:', err);
        });
      } else {
        console.warn('❌ Remote video ref not available');
      }
      
      onRemoteStream?.(stream);
      console.log('✅ Remote stream callback triggered');
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      console.log('🔗 Connection state changed:', state);
      setConnectionState(state);
      onConnectionStateChange?.(state);
    };

    pc.oniceconnectionstatechange = () => {
      console.log('🧊 ICE connection state changed:', pc.iceConnectionState);
    };

    pc.onsignalingstatechange = () => {
      console.log('📡 Signaling state changed:', pc.signalingState);
    };

    return pc;
  }, [sendMessage, onRemoteStream, onConnectionStateChange]);

  async function handleWebSocketMessage(message: any) {
    console.log('WebRTC received message:', message);
    if (message.type !== 'webrtc-signal') return;

    let pc = peerConnectionRef.current;
    if (!pc) {
      console.log('Creating new peer connection for incoming message');
      pc = createPeerConnection();
      peerConnectionRef.current = pc;
    }

    const { data } = message;
    console.log('Processing WebRTC signal:', data.type, 'for role:', role);

    try {
      switch (data.type) {
        case 'offer':
          console.log('=== ADMIN RECEIVED OFFER ===');
          console.log('Role check:', role, 'should be admin');
          console.log('Offer SDP preview:', data.offer.sdp?.substring(0, 200) + '...');
          console.log('Offer contains video:', data.offer.sdp?.includes('m=video') || false);
          console.log('Offer contains audio:', data.offer.sdp?.includes('m=audio') || false);
          
          if (role !== 'admin') {
            console.warn('Non-admin received offer, ignoring');
            break;
          }
          
          console.log('Admin creating answer...');
          
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          console.log('✅ Remote description set successfully');
          console.log('Peer connection state after setting remote:', pc.connectionState);
          console.log('ICE connection state:', pc.iceConnectionState);
          console.log('Signaling state:', pc.signalingState);
          
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          console.log('✅ Answer created and set as local description');
          console.log('Answer SDP contains video:', answer.sdp?.includes('m=video') || false);
          
          if (sendMessage) {
            console.log('📤 Sending answer back to user...');
            sendMessage({
              type: 'webrtc-signal',
              data: {
                type: 'answer',
                answer
              }
            });
            console.log('✅ Answer sent successfully via WebSocket');
          } else {
            console.error('❌ No sendMessage function available for answer!');
          }
          break;

        case 'answer':
          console.log('=== USER RECEIVED ANSWER ===');
          console.log('Answer SDP preview:', data.answer.sdp.substring(0, 200) + '...');
          console.log('Setting remote description...');
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
          console.log('✅ Remote description set from answer');
          break;

        case 'ice-candidate':
          console.log('Received ICE candidate:', data.candidate ? 'valid' : 'null');
          if (data.candidate && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
              console.log('ICE candidate added successfully');
            } catch (error) {
              console.error('Error adding ICE candidate:', error);
            }
          } else {
            console.log('Skipping ICE candidate - no remote description set yet');
          }
          break;
      }
    } catch (error) {
      console.error('Error handling WebRTC signal:', error);
    }
  }

  const startLocalVideo = async () => {
    try {
      console.log('Requesting camera access...');
      
      // Check if browser supports getUserMedia
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Your browser does not support camera access');
      }

      // Check if we're in a secure context (HTTPS or localhost)
      if (!window.isSecureContext && window.location.protocol !== 'http:' && !window.location.hostname.includes('localhost')) {
        throw new Error('Camera access requires HTTPS. Please use a secure connection.');
      }

      let stream: MediaStream | null = null;
      
      // First try with environment (back) camera for mobile devices
      try {
        console.log('Trying back camera...');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { 
            facingMode: 'environment',
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 720, max: 1080 }
          },
          audio: false
        });
        console.log('Back camera access successful');
      } catch (envError: any) {
        console.warn('Back camera not available:', envError.name, envError.message);
        
        // Fallback to front camera
        try {
          console.log('Trying front camera...');
          stream = await navigator.mediaDevices.getUserMedia({
            video: { 
              facingMode: 'user',
              width: { ideal: 1280, max: 1920 },
              height: { ideal: 720, max: 1080 }
            },
            audio: false
          });
          console.log('Front camera access successful');
        } catch (userError: any) {
          console.warn('Front camera not available:', userError.name, userError.message);
          
          // Final fallback to any available camera
          try {
            console.log('Trying any available camera...');
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                width: { ideal: 640, max: 1280 },
                height: { ideal: 480, max: 720 }
              },
              audio: false
            });
            console.log('Default camera access successful');
          } catch (defaultError: any) {
            console.error('All camera attempts failed:', defaultError.name, defaultError.message);
            
            // Provide specific error messages based on error type
            if (defaultError.name === 'NotAllowedError') {
              throw new Error('Camera access denied. Please allow camera permissions and try again.');
            } else if (defaultError.name === 'NotFoundError') {
              throw new Error('No camera detected. Please check that your camera is connected and drivers are installed properly.');
            } else if (defaultError.name === 'NotReadableError') {
              throw new Error('Camera is already in use by another application. Please close other camera applications and try again.');
            } else if (defaultError.name === 'OverconstrainedError') {
              throw new Error('Camera does not support the required settings. Please try with a different camera or update your drivers.');
            } else {
              throw new Error(`Camera hardware issue detected: ${defaultError.message}. Please check camera connection and drivers.`);
            }
          }
        }
      }

      if (!stream) {
        throw new Error('Failed to access camera');
      }

      console.log('Camera stream obtained successfully:', stream.getTracks().map(t => `${t.kind}: ${t.label}`));
      console.log('Stream active:', stream.active, 'tracks count:', stream.getTracks().length);
      setLocalStream(stream);
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        console.log('Local video element srcObject set');
      } else {
        console.warn('No local video ref available');
      }

      // Add tracks to peer connection if it exists
      if (peerConnectionRef.current) {
        stream.getTracks().forEach(track => {
          console.log('Adding track to peer connection:', track.kind);
          peerConnectionRef.current!.addTrack(track, stream);
        });
      }

      return stream;
    } catch (error: any) {
      console.error('Error accessing camera:', error);
      throw error;
    }
  };

  const createOffer = async (streamOverride?: MediaStream) => {
    const stream = streamOverride || localStream;
    console.log('Creating WebRTC offer for role:', role, 'stream:', !!stream);
    console.log('Stream override provided:', !!streamOverride, 'localStream available:', !!localStream);
    
    const pc = peerConnectionRef.current || createPeerConnection();
    
    // Ensure peer connection is created before adding tracks
    if (!peerConnectionRef.current) {
      peerConnectionRef.current = pc;
    }
    
    // For user role, add local stream tracks to send video to admin
    if (stream && role === 'user') {
      console.log('🎥 USER ROLE: Adding stream tracks to peer connection');
      console.log('Stream details before adding:', {
        id: stream.id,
        active: stream.active,
        trackCount: stream.getTracks().length,
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length
      });
      
      // Check if tracks are already added to avoid duplicates
      const existingSenders = pc.getSenders();
      console.log('Existing senders count:', existingSenders.length);
      
      stream.getTracks().forEach((track, index) => {
        console.log(`Track ${index}:`, {
          kind: track.kind,
          label: track.label, 
          enabled: track.enabled,
          readyState: track.readyState,
          id: track.id
        });
        
        // Check if this track is already added
        const existingSender = existingSenders.find(sender => sender.track?.id === track.id);
        if (existingSender) {
          console.log('Track already added, skipping:', track.id);
          return;
        }
        
        try {
          const sender = pc.addTrack(track, stream);
          console.log('✅ Successfully added track to peer connection:', track.kind, sender ? 'sender created' : 'no sender');
        } catch (error) {
          console.error('❌ Error adding track:', error);
        }
      });
      
      console.log('Final sender count after adding tracks:', pc.getSenders().length);
    } else {
      console.log('❌ Cannot add tracks - stream:', !!stream, 'role:', role);
    }

    try {
      console.log('🎯 Creating WebRTC offer...');
      const offer = await pc.createOffer();
      console.log('Offer SDP contains video:', offer.sdp?.includes('m=video') || false);
      console.log('Offer SDP contains audio:', offer.sdp?.includes('m=audio') || false);
      
      await pc.setLocalDescription(offer);
      console.log('✅ Offer created and set as local description');
      
      // Check transceivers to see what's being sent
      const transceivers = pc.getTransceivers();
      console.log('📊 Transceivers after creating offer:', transceivers.map(t => ({
        kind: t.receiver.track?.kind,
        direction: t.direction,
        sender: !!t.sender.track,
        receiver: !!t.receiver.track
      })));

      if (sendMessage) {
        console.log('📤 Sending offer via WebSocket');
        sendMessage({
          type: 'webrtc-signal',
          data: {
            type: 'offer',
            offer
          }
        });
        console.log('✅ WebRTC offer sent successfully');
      } else {
        console.error('❌ No sendMessage function available!');
      }
    } catch (error) {
      console.error('❌ Error creating offer:', error);
      throw error;
    }
  };

  const stopLocalVideo = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
  };

  const closeConnection = () => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    stopLocalVideo();
    setRemoteStream(null);
    setConnectionState('closed');
  };

  useEffect(() => {
    return () => {
      closeConnection();
    };
  }, []);

  return {
    localStream,
    remoteStream,
    connectionState,
    localVideoRef,
    remoteVideoRef,
    startLocalVideo,
    stopLocalVideo,
    createOffer,
    closeConnection,
    handleWebSocketMessage
  };
}
