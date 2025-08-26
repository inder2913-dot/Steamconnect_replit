import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Camera, AlertCircle, CheckCircle } from "lucide-react";
import AdminPortal from "@/pages/agent";
import UserPortal from "@/pages/user";
import LoginPage from "@/pages/login";
import AdminDashboard from "@/pages/admin";
import NotFound from "@/pages/not-found";
import RemoteDesktopTest from "@/pages/remote-desktop-test";
import RemoteAgentTest from "@/pages/remote-agent-test";
import TanoshiiPlatform from "@/pages/tanoshii";
import ChatPortal from "@/pages/chat";
import ChatAgentPortal from "@/pages/chat-agent";
import { AuthGuard } from "@/components/auth-guard";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ThemeToggle } from "@/components/ThemeToggle";

function App() {
  const [location] = useLocation();
  const [currentView, setCurrentView] = useState<'admin' | 'user'>('user');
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
      <ThemeProvider>
        <TooltipProvider>
          <Toaster />
          


        {/* Main Content */}
        <main>
          <Switch>
            <Route path="/login">
              <AuthGuard requireAuth={false}>
                <LoginPage />
              </AuthGuard>
            </Route>
            <Route path="/agent">
              <AuthGuard requireAuth={true}>
                <AdminPortal />
              </AuthGuard>
            </Route>
            <Route path="/admin">
              <AuthGuard requireAuth={true}>
                <AdminDashboard />
              </AuthGuard>
            </Route>
            <Route path="/remote-desktop-test" component={RemoteDesktopTest} />
            <Route path="/remote-agent-test" component={RemoteAgentTest} />
            <Route path="/tanoshii" component={TanoshiiPlatform} />
            <Route path="/chat" component={ChatPortal} />
            <Route path="/chat/agent">
              <AuthGuard requireAuth={true}>
                <ChatAgentPortal />
              </AuthGuard>
            </Route>
            <Route path="/user">
              <UserPortal />
            </Route>
            <Route path="/">
              {currentView === 'admin' ? <AdminPortal /> : <UserPortal />}
            </Route>
            <Route path="*" component={NotFound} />
          </Switch>
        </main>

          {/* Load FontAwesome for icons */}
          <link 
            rel="stylesheet" 
            href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" 
          />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;