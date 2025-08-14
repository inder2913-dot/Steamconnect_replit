import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';

export default function MinimalTest() {
  const [step, setStep] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const log = (msg: string) => {
    console.log(msg);
    setLogs(prev => [...prev, `${new Date().toLocaleTimeString()}: ${msg}`]);
  };

  const test1_Camera = async () => {
    setStep(1);
    log("STEP 1: Testing camera access...");
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
      log(`SUCCESS: Got camera stream with ${mediaStream.getVideoTracks().length} video tracks`);
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        log("SUCCESS: Video displayed locally");
      }
      setStep(2);
    } catch (e: any) {
      log(`FAILED: Camera error - ${e.message}`);
    }
  };

  const test2_LocalLoopback = async () => {
    if (!stream) {
      log("FAILED: No stream available");
      return;
    }
    
    setStep(3);
    log("STEP 2: Testing WebRTC local loopback...");
    
    try {
      // Create two peer connections for local test
      const pc1 = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });
      const pc2 = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });

      // Add stream to pc1
      stream.getTracks().forEach(track => {
        log(`Adding track: ${track.kind}`);
        pc1.addTrack(track, stream);
      });

      // Set up pc2 to receive stream
      pc2.ontrack = (event) => {
        log("SUCCESS: Received track via WebRTC loopback!");
        if (videoRef.current) {
          videoRef.current.srcObject = event.streams[0];
          log("SUCCESS: Remote stream displayed");
        }
      };

      // Set up ICE candidate exchange
      pc1.onicecandidate = (e) => {
        if (e.candidate) pc2.addIceCandidate(e.candidate);
      };
      pc2.onicecandidate = (e) => {
        if (e.candidate) pc1.addIceCandidate(e.candidate);
      };

      // Create offer/answer
      const offer = await pc1.createOffer();
      log(`Offer created - contains video: ${offer.sdp?.includes('m=video')}`);
      
      await pc1.setLocalDescription(offer);
      await pc2.setRemoteDescription(offer);
      
      const answer = await pc2.createAnswer();
      await pc2.setLocalDescription(answer);
      await pc1.setRemoteDescription(answer);
      
      log("SUCCESS: WebRTC handshake completed locally");
      setStep(4);
      
    } catch (e: any) {
      log(`FAILED: WebRTC loopback error - ${e.message}`);
    }
  };

  const test3_WebSocket = () => {
    setStep(5);
    log("STEP 3: Testing WebSocket...");
    
    const ws = new WebSocket(`${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`);
    
    ws.onopen = () => {
      log("SUCCESS: WebSocket connected");
      ws.send(JSON.stringify({ type: 'ping' }));
    };
    
    ws.onmessage = (e) => {
      log(`WebSocket message: ${e.data}`);
    };
    
    ws.onerror = () => {
      log("FAILED: WebSocket error");
    };
    
    ws.onclose = () => {
      log("WebSocket closed");
      setStep(6);
    };
    
    setTimeout(() => ws.close(), 3000);
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Minimal Video Test</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <video 
            ref={videoRef}
            autoPlay 
            playsInline 
            muted 
            className="w-full aspect-video bg-black rounded mb-4"
          />
          
          <div className="space-y-2">
            <Button 
              onClick={test1_Camera} 
              disabled={step >= 1}
              className="w-full"
            >
              {step >= 1 ? "✓" : "1"} Test Camera
            </Button>
            
            <Button 
              onClick={test2_LocalLoopback} 
              disabled={step < 2 || step >= 3}
              className="w-full"
            >
              {step >= 3 ? "✓" : "2"} Test WebRTC Loopback
            </Button>
            
            <Button 
              onClick={test3_WebSocket} 
              disabled={step < 4 || step >= 5}
              className="w-full"
            >
              {step >= 5 ? "✓" : "3"} Test WebSocket
            </Button>
          </div>
        </div>
        
        <div>
          <h3 className="font-semibold mb-2">Test Results:</h3>
          <div className="bg-black text-green-400 p-4 rounded h-96 overflow-y-auto text-sm font-mono">
            {logs.map((log, i) => (
              <div key={i}>{log}</div>
            ))}
          </div>
        </div>
      </div>
      
      <div className="mt-6 p-4 bg-blue-50 rounded">
        <h3 className="font-semibold">Diagnosis Guide:</h3>
        <ul className="mt-2 space-y-1 text-sm">
          <li>• If Step 1 fails: Camera permission/hardware issue</li>
          <li>• If Step 2 fails: WebRTC/browser compatibility issue</li>
          <li>• If Step 3 fails: Network/server connectivity issue</li>
          <li>• If all pass but video calling doesn't work: NAT/firewall blocking peer connections</li>
        </ul>
      </div>
    </div>
  );
}