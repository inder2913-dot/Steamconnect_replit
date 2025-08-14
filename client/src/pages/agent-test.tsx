import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AgentTestPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compositeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [compositeStream, setCompositeStream] = useState<MediaStream | null>(null);
  const [hasVideoSource, setHasVideoSource] = useState(false);

  // Capture agent's video stream from main agent page
  const captureAgentStream = () => {
    // Find the agent's video element from the main agent page
    const agentVideo = document.querySelector('[data-testid="remote-video"]') as HTMLVideoElement;
    
    if (agentVideo && agentVideo.srcObject) {
      console.log('Found agent video stream, using it for test');
      if (videoRef.current) {
        videoRef.current.srcObject = agentVideo.srcObject;
        setHasVideoSource(true);
      }
    } else {
      console.log('No agent video stream found, waiting for agent stream');
      // Don't use camera fallback in test mode - we want to test with actual agent stream
      setHasVideoSource(false);
    }
  };

  // Manual camera fallback if needed for testing
  const startCameraFallback = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 360 },
        audio: false
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setHasVideoSource(true);
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
    }
  };

  // Start composite streaming
  const startCompositeStream = () => {
    const video = videoRef.current;
    const canvas = compositeCanvasRef.current;
    const annotationCanvas = canvasRef.current;
    
    if (!video || !canvas || !annotationCanvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    console.log('Starting composite stream capture...');
    
    const renderFrame = () => {
      // Clear composite canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw video frame
      if (video.videoWidth > 0) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      
      // Draw annotations on top
      ctx.drawImage(annotationCanvas, 0, 0);
      
      if (isStreaming) {
        requestAnimationFrame(renderFrame);
      }
    };
    
    renderFrame();
    
    // Capture stream from composite canvas
    const stream = canvas.captureStream(30);
    setCompositeStream(stream);
    setIsStreaming(true);
    
    console.log('Composite stream created with tracks:', stream.getTracks().length);
  };

  // Stop streaming
  const stopStreaming = () => {
    setIsStreaming(false);
    if (compositeStream) {
      compositeStream.getTracks().forEach(track => track.stop());
      setCompositeStream(null);
    }
  };

  // Drawing functionality
  const startDrawing = (e: React.MouseEvent) => {
    setIsDrawing(true);
    draw(e);
  };

  const draw = (e: React.MouseEvent) => {
    if (!isDrawing) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    ctx.strokeStyle = '#ff0000';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.beginPath();
      }
    }
  };

  const clearAnnotations = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  useEffect(() => {
    // Try to capture agent stream first, with fallback to camera
    captureAgentStream();
    
    // Set up interval to check for agent stream periodically
    const interval = setInterval(() => {
      if (!hasVideoSource) {
        captureAgentStream();
      }
    }, 2000);
    
    return () => clearInterval(interval);
  }, [hasVideoSource]);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Agent Screen Capture Test</CardTitle>
            <p className="text-gray-600">Test capturing agent's annotated view and streaming it</p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Original Video + Annotations */}
              <div>
                <h3 className="text-lg font-semibold mb-3">
                  Agent View (Video + Annotations)
                  {hasVideoSource ? '' : ' - No Video Source'}
                </h3>
                <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                    data-testid="agent-video"
                  />
                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={360}
                    className="absolute top-0 left-0 w-full h-full cursor-crosshair"
                    style={{ zIndex: 10 }}
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    data-testid="annotation-canvas"
                  />
                  {!hasVideoSource && (
                    <div className="absolute inset-0 flex items-center justify-center text-white">
                      <div className="text-center">
                        <div className="text-4xl mb-2">📹</div>
                        <p>Waiting for video source...</p>
                        <p className="text-sm mt-2">Open /agent in another tab with an active session</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex gap-2">
                  <Button 
                    onClick={captureAgentStream}
                    variant="outline"
                  >
                    Refresh Video Source
                  </Button>
                  <Button 
                    onClick={startCameraFallback}
                    variant="outline"
                    size="sm"
                  >
                    Use Camera (Test)
                  </Button>
                  <Button onClick={clearAnnotations} variant="outline">
                    Clear Annotations
                  </Button>
                  <Button 
                    onClick={startCompositeStream}
                    disabled={isStreaming || !hasVideoSource}
                    className="bg-green-600 hover:bg-green-700"
                  >
                    Start Capture
                  </Button>
                  <Button 
                    onClick={stopStreaming}
                    disabled={!isStreaming}
                    variant="destructive"
                  >
                    Stop Capture
                  </Button>
                </div>
              </div>

              {/* Composite Stream Preview */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Captured Stream (What User Sees)</h3>
                <div className="bg-black rounded-lg overflow-hidden aspect-video">
                  {compositeStream ? (
                    <video
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                      ref={(video) => {
                        if (video && compositeStream) {
                          video.srcObject = compositeStream;
                        }
                      }}
                      data-testid="composite-stream-preview"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white">
                      <div className="text-center">
                        <div className="text-4xl mb-2">📹</div>
                        <p>Start capture to see composite stream</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="mt-4">
                  <div className={`inline-flex items-center px-3 py-2 rounded-full text-sm font-medium ${
                    isStreaming ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                  }`}>
                    <div className={`w-2 h-2 rounded-full mr-2 ${
                      isStreaming ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
                    }`}></div>
                    {isStreaming ? 'Capturing' : 'Not Capturing'}
                  </div>
                </div>
              </div>
            </div>

            {/* Hidden composite canvas for stream capture */}
            <canvas
              ref={compositeCanvasRef}
              width={640}
              height={360}
              className="hidden"
              data-testid="hidden-composite-canvas"
            />

            {/* Instructions */}
            <div className="bg-blue-50 p-4 rounded-lg">
              <h4 className="font-semibold text-blue-900 mb-2">Test Instructions:</h4>
              <ol className="list-decimal list-inside text-blue-800 space-y-1">
                <li>Open /agent in another tab and create a session with a user connected</li>
                <li>This page will automatically detect and use the agent's video stream</li>
                <li>Draw annotations on the left video by clicking and dragging</li>
                <li>Click "Start Capture" to begin streaming the composite view</li>
                <li>The right side shows what the user would see (video + annotations combined)</li>
                <li>This composite stream demonstrates the return stream functionality</li>
              </ol>
            </div>

            {/* Stream Info */}
            {compositeStream && (
              <div className="bg-green-50 p-4 rounded-lg">
                <h4 className="font-semibold text-green-900 mb-2">Stream Information:</h4>
                <ul className="text-green-800 space-y-1">
                  <li>Stream active: {isStreaming ? 'Yes' : 'No'}</li>
                  <li>Video tracks: {compositeStream.getVideoTracks().length}</li>
                  <li>Audio tracks: {compositeStream.getAudioTracks().length}</li>
                  <li>Stream ID: {compositeStream.id.substring(0, 8)}...</li>
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}