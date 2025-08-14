export const WebRTCConfig: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

export interface WebRTCSignal {
  type: 'offer' | 'answer' | 'ice-candidate';
  offer?: RTCSessionDescriptionInit;
  answer?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export class WebRTCManager {
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private onSignal?: (signal: WebRTCSignal) => void;
  private onRemoteStream?: (stream: MediaStream) => void;

  constructor(
    onSignal?: (signal: WebRTCSignal) => void,
    onRemoteStream?: (stream: MediaStream) => void
  ) {
    this.onSignal = onSignal;
    this.onRemoteStream = onRemoteStream;
  }

  createPeerConnection() {
    this.peerConnection = new RTCPeerConnection(WebRTCConfig);

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.onSignal) {
        this.onSignal({
          type: 'ice-candidate',
          candidate: event.candidate.toJSON()
        });
      }
    };

    this.peerConnection.ontrack = (event) => {
      if (this.onRemoteStream) {
        this.onRemoteStream(event.streams[0]);
      }
    };

    return this.peerConnection;
  }

  async startLocalVideo(): Promise<MediaStream> {
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });

      if (this.peerConnection) {
        this.localStream.getTracks().forEach(track => {
          this.peerConnection!.addTrack(track, this.localStream!);
        });
      }

      return this.localStream;
    } catch (error) {
      console.error('Error starting local video:', error);
      throw error;
    }
  }

  async createOffer(): Promise<void> {
    if (!this.peerConnection) {
      this.createPeerConnection();
    }

    const offer = await this.peerConnection!.createOffer();
    await this.peerConnection!.setLocalDescription(offer);

    if (this.onSignal) {
      this.onSignal({
        type: 'offer',
        offer
      });
    }
  }

  async handleSignal(signal: WebRTCSignal): Promise<void> {
    if (!this.peerConnection) {
      this.createPeerConnection();
    }

    switch (signal.type) {
      case 'offer':
        await this.peerConnection!.setRemoteDescription(
          new RTCSessionDescription(signal.offer!)
        );
        const answer = await this.peerConnection!.createAnswer();
        await this.peerConnection!.setLocalDescription(answer);
        
        if (this.onSignal) {
          this.onSignal({
            type: 'answer',
            answer
          });
        }
        break;

      case 'answer':
        await this.peerConnection!.setRemoteDescription(
          new RTCSessionDescription(signal.answer!)
        );
        break;

      case 'ice-candidate':
        await this.peerConnection!.addIceCandidate(
          new RTCIceCandidate(signal.candidate!)
        );
        break;
    }
  }

  stopLocalVideo(): void {
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }
  }

  close(): void {
    this.stopLocalVideo();
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }
  }
}
