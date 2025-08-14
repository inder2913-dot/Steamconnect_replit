import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function DebugVideo() {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const localVideoRef = useRef<HTMLVideoElement>(null);

  const addLog = (message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    const logMessage = `${timestamp}: ${message}`;
    console.log(logMessage);
    setLogs(prev => [...prev, logMessage]);
  };

  const testCamera = async () => {
    try {
      addLog('🎥 Testing camera access...');
      
      // Test basic camera access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: true, 
        audio: false 
      });
      
      addLog(`✅ Camera access successful!`);
      addLog(`📹 Stream active: ${stream.active}`);
      addLog(`📹 Video tracks: ${stream.getVideoTracks().length}`);
      
      stream.getVideoTracks().forEach((track, index) => {
        addLog(`📹 Track ${index}: ${track.label} (${track.kind}, enabled: ${track.enabled}, readyState: ${track.readyState})`);
      });
      
      setLocalStream(stream);
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        addLog('📺 Video element updated');
      }
      
    } catch (error: any) {
      addLog(`❌ Camera error: ${error.name} - ${error.message}`);
    }
  };

  const testWebSocket = () => {
    try {
      addLog('🔌 Testing WebSocket connection...');
      
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      addLog(`🔌 Connecting to: ${wsUrl}`);
      
      const ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        addLog('✅ WebSocket connected successfully!');
        ws.send(JSON.stringify({ type: 'test', message: 'Hello from debug page' }));
        setTimeout(() => ws.close(), 2000);
      };
      
      ws.onmessage = (event) => {
        addLog(`📨 WebSocket message: ${event.data}`);
      };
      
      ws.onerror = (error) => {
        addLog(`❌ WebSocket error: ${error}`);
      };
      
      ws.onclose = (event) => {
        addLog(`🔌 WebSocket closed: ${event.code} ${event.reason}`);
      };
      
    } catch (error: any) {
      addLog(`❌ WebSocket test failed: ${error.message}`);
    }
  };

  const testWebRTC = async () => {
    try {
      addLog('🔗 Testing WebRTC peer connection...');
      
      const config = {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      };
      
      const pc = new RTCPeerConnection(config);
      addLog('✅ Peer connection created');
      
      // Add current stream if available
      if (localStream) {
        localStream.getTracks().forEach(track => {
          pc.addTrack(track, localStream);
          addLog(`🎬 Added track: ${track.kind}`);
        });
      }
      
      // Create offer
      const offer = await pc.createOffer();
      addLog(`📤 Offer created: ${offer.type}`);
      addLog(`📤 Offer SDP contains video: ${offer.sdp?.includes('m=video') ? 'YES' : 'NO'}`);
      
      await pc.setLocalDescription(offer);
      addLog('✅ Local description set');
      
      pc.close();
      addLog('🔗 Peer connection closed');
      
    } catch (error: any) {
      addLog(`❌ WebRTC test failed: ${error.message}`);
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-4xl mx-auto">
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Video Debug Tool</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Video Preview */}
              <div>
                <h3 className="text-lg font-semibold mb-4">Camera Preview</h3>
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full aspect-video bg-black rounded"
                  data-testid="debug-video"
                />
                
                <div className="mt-4 space-y-2">
                  <Button onClick={testCamera} className="w-full" data-testid="test-camera">
                    Test Camera
                  </Button>
                  <Button onClick={testWebSocket} className="w-full" data-testid="test-websocket">
                    Test WebSocket
                  </Button>
                  <Button onClick={testWebRTC} className="w-full" data-testid="test-webrtc">
                    Test WebRTC
                  </Button>
                  <Button onClick={clearLogs} variant="outline" className="w-full" data-testid="clear-logs">
                    Clear Logs
                  </Button>
                </div>
              </div>

              {/* Debug Logs */}
              <div>
                <h3 className="text-lg font-semibold mb-4">Debug Logs</h3>
                <div className="bg-black text-green-400 p-4 rounded h-96 overflow-y-auto font-mono text-sm">
                  {logs.length === 0 ? (
                    <p className="text-gray-500">No logs yet. Click the test buttons to start debugging.</p>
                  ) : (
                    logs.map((log, index) => (
                      <div key={index} className="mb-1">
                        {log}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}