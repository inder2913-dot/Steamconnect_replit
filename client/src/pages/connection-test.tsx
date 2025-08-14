import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function ConnectionTestPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [hasCamera, setHasCamera] = useState<boolean | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [connectionStatus, setConnectionStatus] = useState('Not tested');

  // Test camera access
  const testCamera = async () => {
    try {
      setConnectionStatus('Testing camera access...');
      setCameraError('');
      
      const testStream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 640 }, 
          height: { ideal: 480 },
          facingMode: 'user'
        },
        audio: false
      });
      
      setStream(testStream);
      setHasCamera(true);
      setConnectionStatus('Camera access successful');
      
      if (videoRef.current) {
        videoRef.current.srcObject = testStream;
        await videoRef.current.play();
      }
    } catch (error) {
      console.error('Camera test failed:', error);
      setHasCamera(false);
      setConnectionStatus('Camera access failed');
      
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          setCameraError('Camera permission denied. Please allow camera access and try again.');
        } else if (error.name === 'NotFoundError') {
          setCameraError('No camera found on this device.');
        } else if (error.name === 'NotSupportedError') {
          setCameraError('Camera not supported in this browser.');
        } else {
          setCameraError(`Camera error: ${error.message}`);
        }
      }
    }
  };

  // Test WebRTC connection
  const testWebRTC = async () => {
    try {
      setConnectionStatus('Testing WebRTC connection...');
      
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun.stunprotocol.org:3478' }
        ],
        iceCandidatePoolSize: 10
      });

      let candidatesReceived = 0;
      
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          candidatesReceived++;
          console.log('Received ICE candidate:', event.candidate);
        } else {
          console.log('ICE candidate gathering complete. Total candidates:', candidatesReceived);
          if (candidatesReceived > 0) {
            setConnectionStatus(`WebRTC test passed (${candidatesReceived} ICE candidates)`);
          } else {
            setConnectionStatus('WebRTC test failed - no ICE candidates');
          }
        }
      };

      if (stream) {
        stream.getTracks().forEach(track => {
          pc.addTrack(track, stream);
        });
      }

      // Create offer to trigger ICE gathering
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      
      setTimeout(() => {
        pc.close();
      }, 5000);
      
    } catch (error) {
      console.error('WebRTC test failed:', error);
      setConnectionStatus(`WebRTC test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  // Stop camera
  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setHasCamera(null);
    setConnectionStatus('Stopped');
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Camera & WebRTC Connection Test</CardTitle>
            <p className="text-gray-600">Test your camera and network connection before joining a session</p>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Status */}
            <div className="flex items-center gap-4">
              <Badge variant={hasCamera === true ? 'default' : hasCamera === false ? 'destructive' : 'secondary'}>
                {hasCamera === true ? '✓ Camera OK' : hasCamera === false ? '✗ Camera Failed' : '● Camera Not Tested'}
              </Badge>
              <span className="text-sm text-gray-600">{connectionStatus}</span>
            </div>

            {/* Video Preview */}
            <div className="relative bg-black rounded-lg overflow-hidden aspect-video max-w-2xl">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
                data-testid="test-video"
              />
              {!stream && (
                <div className="absolute inset-0 flex items-center justify-center text-white">
                  <div className="text-center">
                    <div className="text-6xl mb-4">📹</div>
                    <p className="text-xl">Camera Test</p>
                    <p className="text-sm mt-2">Click "Test Camera" to begin</p>
                  </div>
                </div>
              )}
              {stream && (
                <div className="absolute top-4 left-4 bg-green-500 text-white px-3 py-2 rounded-full text-sm font-medium">
                  ● CAMERA ACTIVE
                </div>
              )}
            </div>

            {/* Error Message */}
            {cameraError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <h4 className="font-semibold text-red-800 mb-2">Camera Error</h4>
                <p className="text-red-700">{cameraError}</p>
              </div>
            )}

            {/* Controls */}
            <div className="flex gap-4">
              <Button 
                onClick={testCamera}
                disabled={!!stream}
                className="bg-blue-500 hover:bg-blue-600"
              >
                📹 Test Camera
              </Button>
              <Button 
                onClick={testWebRTC}
                disabled={!stream}
                variant="outline"
              >
                🌐 Test WebRTC
              </Button>
              <Button 
                onClick={stopCamera}
                disabled={!stream}
                variant="destructive"
              >
                ⏹ Stop Camera
              </Button>
            </div>

            {/* Instructions */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h4 className="font-semibold text-blue-800 mb-2">Troubleshooting Tips</h4>
              <ul className="text-blue-700 space-y-1 text-sm">
                <li>• Make sure your camera is not being used by another app</li>
                <li>• Check browser permissions for camera access</li>
                <li>• Try refreshing the page if camera fails to start</li>
                <li>• On mobile, make sure you're using HTTPS</li>
                <li>• If WebRTC fails, check your network connection</li>
              </ul>
            </div>

            {/* Browser Info */}
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h4 className="font-semibold text-gray-800 mb-2">Browser Information</h4>
              <div className="text-gray-700 text-sm space-y-1">
                <p>User Agent: {navigator.userAgent}</p>
                <p>WebRTC Support: {typeof RTCPeerConnection !== 'undefined' ? '✓ Yes' : '✗ No'}</p>
                <p>getUserMedia Support: {navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? '✓ Yes' : '✗ No'}</p>
                <p>Is HTTPS: {window.location.protocol === 'https:' ? '✓ Yes' : '✗ No'}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}