import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Camera, AlertCircle, CheckCircle } from "lucide-react";
import AdminPortal from "@/pages/admin";
import UserPortal from "@/pages/user";
import SimpleVideo from "@/pages/simple-video";
import DebugVideo from "@/pages/debug-video";
import MinimalTest from "@/pages/minimal-test";
import FixedVideo from "@/pages/fixed-video";
import SocketIOVideo from "@/pages/socketio-video";
import NotFound from "@/pages/not-found";

function App() {
  const [currentView, setCurrentView] = useState<'admin' | 'user'>('admin');
  const [cameraTestOpen, setCameraTestOpen] = useState(false);
  const [cameraTestResult, setCameraTestResult] = useState<string>('');
  const [cameraTestStatus, setCameraTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  
  const testCameraAccess = async () => {
    setCameraTestStatus('testing');
    setCameraTestResult('Testing camera access...');
    
    try {
      // Check browser support
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Browser does not support camera access');
      }
      
      setCameraTestResult('Browser supports camera access ✓\nRequesting camera permission...');
      
      // Try to get camera access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 640 },
          height: { ideal: 480 }
        }
      });
      
      const videoTracks = stream.getVideoTracks();
      setCameraTestResult(`Camera access successful! ✓
Found ${videoTracks.length} video track(s):
${videoTracks.map(track => `- ${track.label || 'Camera'} (${track.kind})`).join('\n')}

Stream details:
- Active: ${stream.active}
- Video tracks: ${videoTracks.length}
- Ready for WebRTC streaming`);
      
      setCameraTestStatus('success');
      
      // Stop the stream since this is just a test
      stream.getTracks().forEach(track => track.stop());
      
    } catch (error: any) {
      let errorMessage = `Camera test failed: ${error.message}`;
      
      if (error.name === 'NotAllowedError') {
        errorMessage += '\n\n❌ Permission denied. Please allow camera access and try again.';
      } else if (error.name === 'NotFoundError') {
        errorMessage += '\n\n❌ No camera detected. Please check camera connection.';
      } else if (error.name === 'NotReadableError') {
        errorMessage += '\n\n❌ Camera in use by another application.';
      } else if (error.name === 'OverconstrainedError') {
        errorMessage += '\n\n❌ Camera does not support requested settings.';
      }
      
      setCameraTestResult(errorMessage);
      setCameraTestStatus('error');
    }
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        
        {/* Navigation Header */}
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center h-16">
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 bg-gradient-to-br from-primary to-blue-600 rounded-lg flex items-center justify-center">
                    <i className="fas fa-eye text-white text-sm"></i>
                  </div>
                  <h1 className="text-xl font-bold text-gray-900">AugVue</h1>
                </div>
                <span className="text-sm text-gray-500">Remote Visual Assistance</span>
              </div>
              
              <div className="flex items-center space-x-4">
                <div className="hidden md:flex items-center space-x-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm text-gray-600">System Online</span>
                </div>
                
                {/* Camera Test Button */}
                <Dialog open={cameraTestOpen} onOpenChange={setCameraTestOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" className="flex items-center gap-2">
                      <Camera className="w-4 h-4" />
                      Test Camera
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                      <DialogTitle>Camera Access Test</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <Button 
                          onClick={testCameraAccess}
                          disabled={cameraTestStatus === 'testing'}
                          className="flex items-center gap-2"
                        >
                          {cameraTestStatus === 'testing' ? (
                            <>Testing...</>
                          ) : cameraTestStatus === 'success' ? (
                            <>
                              <CheckCircle className="w-4 h-4" />
                              Test Again
                            </>
                          ) : cameraTestStatus === 'error' ? (
                            <>
                              <AlertCircle className="w-4 h-4" />
                              Retry Test
                            </>
                          ) : (
                            <>
                              <Camera className="w-4 h-4" />
                              Start Camera Test
                            </>
                          )}
                        </Button>
                        {cameraTestStatus === 'success' && (
                          <div className="flex items-center text-green-600 gap-1">
                            <CheckCircle className="w-4 h-4" />
                            <span className="text-sm">Camera Ready</span>
                          </div>
                        )}
                        {cameraTestStatus === 'error' && (
                          <div className="flex items-center text-red-600 gap-1">
                            <AlertCircle className="w-4 h-4" />
                            <span className="text-sm">Camera Issue</span>
                          </div>
                        )}
                      </div>
                      
                      {cameraTestResult && (
                        <div className="bg-gray-50 p-4 rounded-lg">
                          <pre className="text-sm whitespace-pre-wrap font-mono">
                            {cameraTestResult}
                          </pre>
                        </div>
                      )}
                      
                      <div className="text-sm text-gray-600 space-y-2">
                        <p><strong>This test checks:</strong></p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                          <li>Browser camera support</li>
                          <li>Camera hardware detection</li>
                          <li>Permission handling</li>
                          <li>Video stream creation</li>
                        </ul>
                        <p className="mt-2">
                          <strong>If the test passes:</strong> Your camera will work in the main application for video streaming with remote support sessions.
                        </p>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
                
                {/* Role Toggle Buttons */}
                <div className="flex bg-gray-100 p-1 rounded-lg">
                  <Button
                    variant={currentView === 'admin' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setCurrentView('admin')}
                    className="px-4 py-2 text-sm font-medium"
                  >
                    Admin Portal
                  </Button>
                  <Button
                    variant={currentView === 'user' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setCurrentView('user')}
                    className="px-4 py-2 text-sm font-medium"
                  >
                    User Portal
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main>
          <Switch>
            <Route path="/simple" component={SimpleVideo} />
            <Route path="/debug" component={DebugVideo} />
            <Route path="/test" component={MinimalTest} />
            <Route path="/fixed" component={FixedVideo} />
            <Route path="/socketio" component={SocketIOVideo} />
            <Route path="*">
              {currentView === 'admin' ? <AdminPortal /> : <UserPortal />}
            </Route>
          </Switch>
        </main>

        {/* Load FontAwesome for icons */}
        <link 
          rel="stylesheet" 
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" 
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
