import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { 
  Download, 
  Monitor, 
  Smartphone, 
  Laptop, 
  Users, 
  Shield, 
  Zap,
  CheckCircle,
  AlertCircle,
  Info,
  ExternalLink
} from 'lucide-react';

const RemoteDesktopTest = () => {
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [connectedDevices, setConnectedDevices] = useState<Array<{
    id: string;
    name: string;
    os: string;
    version: string;
    ip: string;
    status: 'online' | 'offline';
  }>>([
    {
      id: '1',
      name: 'John\'s Laptop',
      os: 'Windows',
      version: '11 Pro',
      ip: '192.168.1.101',
      status: 'online'
    },
    {
      id: '2', 
      name: 'Sarah\'s MacBook',
      os: 'macOS',
      version: 'Sonoma 14.2',
      ip: '192.168.1.102',
      status: 'online'
    }
  ]);

  const downloadAgent = (platform: 'windows' | 'macos' | 'linux') => {
    // Create download link and trigger download
    const downloadUrl = `/api/download/agent/${platform}`;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `AugVue-Remote-Agent-${platform}.tar.gz`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const connectToDevice = (deviceId: string) => {
    setConnectionStatus('connecting');
    setTimeout(() => {
      setConnectionStatus('connected');
      alert(`Connected to device ${deviceId}! Remote control session started.\n\nNote: This is a test interface - actual remote control will be implemented.`);
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-blue-900 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white rounded-full mb-4">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">AV</span>
            </div>
          </div>
          <h1 className="text-4xl font-bold text-white mb-2">Remote Desktop Control</h1>
          <p className="text-blue-200 mb-4">Testing Environment - Enterprise Remote Support</p>
          <Badge variant="outline" className="bg-yellow-100 text-yellow-800 border-yellow-300">
            🧪 PROTOTYPE TESTING
          </Badge>
        </div>

        {/* Feature Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="bg-white/10 border-white/20 text-white">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center text-lg">
                <Monitor className="w-5 h-5 mr-2" />
                Full Desktop Control
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-blue-100 text-sm">
                Complete mouse and keyboard control of remote devices with real-time screen streaming.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white/10 border-white/20 text-white">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center text-lg">
                <Shield className="w-5 h-5 mr-2" />
                Enterprise Security
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-blue-100 text-sm">
                End-to-end encryption, session logging, and permission-based access control.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white/10 border-white/20 text-white">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center text-lg">
                <Zap className="w-5 h-5 mr-2" />
                Cross-Platform
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-blue-100 text-sm">
                Native agents for Windows, macOS, and Linux with optimized performance.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Desktop Agent Downloads */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Download className="w-5 h-5 mr-2" />
                Desktop Agent Downloads
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert>
                <Info className="w-4 h-4" />
                <AlertDescription>
                  Install the AugVue Remote Agent on end-user devices to enable remote desktop control.
                </AlertDescription>
              </Alert>

              <div className="space-y-3">
                {/* Windows Agent */}
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mr-3">
                      <Monitor className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <h4 className="font-medium">Windows Installer</h4>
                      <p className="text-sm text-gray-600">Auto-installer with shortcuts & registry</p>
                    </div>
                  </div>
                  <Button onClick={() => downloadAgent('windows')} size="sm">
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                </div>

                {/* macOS Agent */}
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center mr-3">
                      <Laptop className="w-5 h-5 text-gray-600" />
                    </div>
                    <div>
                      <h4 className="font-medium">macOS Agent</h4>
                      <p className="text-sm text-gray-600">For macOS 12+ (Universal)</p>
                    </div>
                  </div>
                  <Button onClick={() => downloadAgent('macos')} size="sm">
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                </div>

                {/* Linux Agent */}
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center mr-3">
                      <Smartphone className="w-5 h-5 text-orange-600" />
                    </div>
                    <div>
                      <h4 className="font-medium">Linux Agent</h4>
                      <p className="text-sm text-gray-600">For Ubuntu/Debian/RHEL</p>
                    </div>
                  </div>
                  <Button onClick={() => downloadAgent('linux')} size="sm">
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                </div>
              </div>

              <Alert>
                <CheckCircle className="w-4 h-4" />
                <AlertDescription>
                  <strong>Windows:</strong> Extract and run installer-windows.bat as Administrator<br/>
                  <strong>Mac/Linux:</strong> Extract, run npm install, then npm start<br/>
                  Agents automatically appear in "Connected Devices" when running.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>

          {/* Connected Devices */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Users className="w-5 h-5 mr-2" />
                Connected Devices
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {connectionStatus === 'connected' && (
                <Alert className="border-green-200 bg-green-50">
                  <CheckCircle className="w-4 h-4 text-green-600" />
                  <AlertDescription className="text-green-700">
                    Remote control session active. You can now control the target device.
                  </AlertDescription>
                </Alert>
              )}

              {connectionStatus === 'connecting' && (
                <Alert className="border-blue-200 bg-blue-50">
                  <AlertCircle className="w-4 h-4 text-blue-600" />
                  <AlertDescription className="text-blue-700">
                    Connecting to remote device... Please wait.
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-3">
                {connectedDevices.map((device) => (
                  <div key={device.id} className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="flex items-center">
                      <div className="w-3 h-3 bg-green-500 rounded-full mr-3"></div>
                      <div>
                        <h4 className="font-medium">{device.name}</h4>
                        <p className="text-sm text-gray-600">
                          {device.os} {device.version} • {device.ip}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Badge variant="outline" className="text-green-600 border-green-600">
                        {device.status}
                      </Badge>
                      <Button 
                        onClick={() => connectToDevice(device.id)} 
                        size="sm"
                        disabled={connectionStatus === 'connecting'}
                      >
                        {connectionStatus === 'connecting' ? 'Connecting...' : 'Connect'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {connectedDevices.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <Monitor className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No devices connected</p>
                  <p className="text-sm">Install agents on target devices to see them here</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Technical Specifications */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Technical Implementation Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <h4 className="font-medium mb-2">Architecture</h4>
                <ul className="text-sm space-y-1 text-gray-600">
                  <li>• Electron-based desktop agents</li>
                  <li>• WebRTC P2P connections</li>
                  <li>• Socket.IO signaling server</li>
                  <li>• End-to-end encryption</li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Capabilities</h4>
                <ul className="text-sm space-y-1 text-gray-600">
                  <li>• Real-time screen streaming</li>
                  <li>• Mouse & keyboard control</li>
                  <li>• File transfer</li>
                  <li>• Multi-monitor support</li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Security</h4>
                <ul className="text-sm space-y-1 text-gray-600">
                  <li>• AES-256 encryption</li>
                  <li>• Session-based authentication</li>
                  <li>• Permission management</li>
                  <li>• Activity logging</li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Performance</h4>
                <ul className="text-sm space-y-1 text-gray-600">
                  <li>• Low-latency streaming</li>
                  <li>• Adaptive quality</li>
                  <li>• Bandwidth optimization</li>
                  <li>• Hardware acceleration</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Navigation */}
        <div className="text-center mt-8">
          <Button asChild variant="outline" className="mr-4">
            <a href="/remote-agent-test">
              <ExternalLink className="w-4 h-4 mr-2" />
              Test Agent Interface
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href="/">
              ← Back to Main App
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default RemoteDesktopTest;