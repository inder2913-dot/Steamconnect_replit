import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function VideoTest() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string>('');
  const [status, setStatus] = useState<string>('Not started');
  const [serverConnected, setServerConnected] = useState<boolean>(false);

  const testServerConnection = async () => {
    try {
      const response = await fetch('/api/rooms');
      if (response.ok) {
        setServerConnected(true);
        console.log('Server connection successful');
      } else {
        setServerConnected(false);
        console.log('Server connection failed:', response.status);
      }
    } catch (err) {
      setServerConnected(false);
      console.log('Server connection error:', err);
    }
  };

  useEffect(() => {
    testServerConnection();
  }, []);

  const startCamera = async () => {
    try {
      setError('');
      setStatus('Requesting camera access...');
      
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }, 
        audio: false 
      });
      
      setStatus('Camera access granted');
      setStream(mediaStream);
      
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      
      console.log('Stream tracks:', mediaStream.getTracks().map(track => ({
        kind: track.kind,
        enabled: track.enabled,
        readyState: track.readyState,
        settings: track.getSettings()
      })));
      
      setStatus(`Camera active - ${mediaStream.getTracks().length} tracks`);
    } catch (err) {
      console.error('Camera error:', err);
      setError(err instanceof Error ? err.message : 'Failed to access camera');
      setStatus('Camera access failed');
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setStatus('Camera stopped');
    }
  };

  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Video Transmission Test</h1>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Video Preview */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Camera Preview</h2>
          <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
              data-testid="video-preview"
            />
            {!stream && (
              <div className="absolute inset-0 flex items-center justify-center text-white">
                <div className="text-center">
                  <div className="text-4xl mb-2">📹</div>
                  <p>Camera Preview</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Controls and Status */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Controls</h2>
          
          <div className="space-y-3">
            <Button 
              onClick={startCamera}
              disabled={!!stream}
              className="w-full"
              data-testid="button-start-camera"
            >
              Start Camera
            </Button>
            
            <Button 
              onClick={stopCamera}
              disabled={!stream}
              variant="destructive"
              className="w-full"
              data-testid="button-stop-camera"
            >
              Stop Camera
            </Button>
          </div>

          <div className="space-y-4">
            <div>
              <h3 className="font-medium">Server Connection:</h3>
              <p className={`text-sm ${serverConnected ? 'text-green-600' : 'text-red-600'}`}>
                {serverConnected ? '✓ Connected' : '✗ Not Connected'}
              </p>
            </div>
            
            <div>
              <h3 className="font-medium">Camera Status:</h3>
              <p className={`text-sm ${error ? 'text-red-600' : 'text-green-600'}`}>
                {error || status}
              </p>
            </div>

            {stream && (
              <div>
                <h3 className="font-medium">Stream Info:</h3>
                <div className="text-sm space-y-1">
                  <p>Tracks: {stream.getTracks().length}</p>
                  {stream.getTracks().map((track, index) => (
                    <div key={index} className="ml-2">
                      <p>• {track.kind}: {track.readyState}</p>
                      <p className="ml-4 text-xs text-gray-600">
                        {JSON.stringify(track.getSettings())}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-blue-50 p-4 rounded-lg">
            <h3 className="font-medium text-blue-800 mb-2">Test Instructions:</h3>
            <ol className="text-sm text-blue-700 space-y-1">
              <li>1. Click "Start Camera"</li>
              <li>2. Allow camera permission when prompted</li>
              <li>3. Verify you see your camera feed</li>
              <li>4. Check stream info shows active tracks</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}