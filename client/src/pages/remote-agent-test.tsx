import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { 
  Monitor, 
  Mouse, 
  Keyboard, 
  FileText, 
  Settings, 
  Power,
  Download,
  Upload,
  Pause,
  Play,
  RotateCcw,
  Maximize,
  Minimize,
  Camera,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Users,
  Shield,
  CheckCircle,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';

const RemoteAgentTest = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [controlActive, setControlActive] = useState(false);
  const [screenStream, setScreenStream] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [currentCommand, setCurrentCommand] = useState('');

  // Mock connected devices
  const connectedDevices = [
    {
      id: 'device-1',
      name: 'John\'s Windows Laptop',
      os: 'Windows 11 Pro',
      ip: '192.168.1.101',
      status: 'online' as const,
      screenResolution: '1920x1080',
      cpuUsage: '23%',
      memoryUsage: '67%'
    },
    {
      id: 'device-2',
      name: 'Sarah\'s MacBook Pro',
      os: 'macOS Sonoma 14.2',
      ip: '192.168.1.102',
      status: 'online' as const,
      screenResolution: '2560x1600',
      cpuUsage: '18%',
      memoryUsage: '45%'
    }
  ];

  const connectToDevice = (deviceId: string) => {
    setSelectedDevice(deviceId);
    setIsConnected(true);
    setScreenStream(true);
    alert('Connected to device! Remote desktop session started.\n\nNote: This is a test interface - actual remote control functionality will be implemented.');
  };

  const toggleControl = () => {
    setControlActive(!controlActive);
  };

  const executeCommand = () => {
    if (currentCommand.trim()) {
      setCommandHistory([...commandHistory, `> ${currentCommand}`, `Command executed on remote device.`]);
      setCurrentCommand('');
    }
  };

  const transferFile = (direction: 'upload' | 'download') => {
    alert(`File ${direction} ${direction === 'upload' ? 'to' : 'from'} remote device initiated.\n\nNote: This is a prototype - actual file transfer will be implemented.`);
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
          <h1 className="text-4xl font-bold text-white mb-2">Remote Control Agent Portal</h1>
          <p className="text-blue-200 mb-4">Enterprise Remote Desktop Support</p>
          <Badge variant="outline" className="bg-yellow-100 text-yellow-800 border-yellow-300">
            🧪 TESTING INTERFACE
          </Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Device Selection & Connection */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Users className="w-5 h-5 mr-2" />
                Available Devices
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {connectedDevices.map((device) => (
                <div key={device.id} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-medium">{device.name}</h4>
                    <Badge variant={device.status === 'online' ? 'default' : 'secondary'}>
                      {device.status}
                    </Badge>
                  </div>
                  <div className="text-sm text-gray-600 space-y-1">
                    <p>{device.os}</p>
                    <p>IP: {device.ip}</p>
                    <p>Screen: {device.screenResolution}</p>
                    <p>CPU: {device.cpuUsage} | Memory: {device.memoryUsage}</p>
                  </div>
                  <Button 
                    onClick={() => connectToDevice(device.id)}
                    className="w-full mt-3"
                    variant={selectedDevice === device.id ? 'secondary' : 'default'}
                    disabled={selectedDevice === device.id && isConnected}
                  >
                    {selectedDevice === device.id && isConnected ? 'Connected' : 'Connect'}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Remote Desktop Controls */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Monitor className="w-5 h-5 mr-2" />
                Remote Desktop Controls
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isConnected && (
                <Alert>
                  <AlertTriangle className="w-4 h-4" />
                  <AlertDescription>
                    Connect to a device to access remote desktop controls.
                  </AlertDescription>
                </Alert>
              )}

              {isConnected && (
                <>
                  <Alert className="border-green-200 bg-green-50">
                    <CheckCircle className="w-4 h-4 text-green-600" />
                    <AlertDescription className="text-green-700">
                      Connected to {connectedDevices.find(d => d.id === selectedDevice)?.name}
                    </AlertDescription>
                  </Alert>

                  {/* Screen Control */}
                  <div className="space-y-3">
                    <h4 className="font-medium">Screen Control</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <Button 
                        onClick={toggleControl}
                        variant={controlActive ? 'secondary' : 'outline'}
                        size="sm"
                      >
                        <Mouse className="w-4 h-4 mr-2" />
                        {controlActive ? 'Release Control' : 'Take Control'}
                      </Button>
                      <Button variant="outline" size="sm">
                        <Maximize className="w-4 h-4 mr-2" />
                        Fullscreen
                      </Button>
                      <Button variant="outline" size="sm">
                        <Camera className="w-4 h-4 mr-2" />
                        Screenshot
                      </Button>
                      <Button variant="outline" size="sm">
                        <RotateCcw className="w-4 h-4 mr-2" />
                        Refresh
                      </Button>
                    </div>
                  </div>

                  {/* Audio Controls */}
                  <div className="space-y-3">
                    <h4 className="font-medium">Audio Controls</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <Button 
                        onClick={() => setAudioEnabled(!audioEnabled)}
                        variant={audioEnabled ? 'secondary' : 'outline'}
                        size="sm"
                      >
                        {audioEnabled ? <Mic className="w-4 h-4 mr-2" /> : <MicOff className="w-4 h-4 mr-2" />}
                        {audioEnabled ? 'Mute Mic' : 'Enable Mic'}
                      </Button>
                      <Button variant="outline" size="sm">
                        <Volume2 className="w-4 h-4 mr-2" />
                        System Audio
                      </Button>
                    </div>
                  </div>

                  {/* File Transfer */}
                  <div className="space-y-3">
                    <h4 className="font-medium">File Transfer</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <Button 
                        onClick={() => transferFile('upload')}
                        variant="outline" 
                        size="sm"
                      >
                        <Upload className="w-4 h-4 mr-2" />
                        Send File
                      </Button>
                      <Button 
                        onClick={() => transferFile('download')}
                        variant="outline" 
                        size="sm"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Get File
                      </Button>
                    </div>
                  </div>

                  {/* Session Controls */}
                  <div className="space-y-3">
                    <h4 className="font-medium">Session Management</h4>
                    <div className="grid grid-cols-1 gap-2">
                      <Button variant="outline" size="sm">
                        <Pause className="w-4 h-4 mr-2" />
                        Pause Session
                      </Button>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => {
                          setIsConnected(false);
                          setSelectedDevice(null);
                          setControlActive(false);
                          setScreenStream(false);
                        }}
                      >
                        <Power className="w-4 h-4 mr-2" />
                        End Session
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Command Terminal & System Info */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Keyboard className="w-5 h-5 mr-2" />
                Remote Command Terminal
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isConnected ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="command">Execute Command</Label>
                    <div className="flex space-x-2">
                      <Input
                        id="command"
                        value={currentCommand}
                        onChange={(e) => setCurrentCommand(e.target.value)}
                        placeholder="Enter command..."
                        onKeyPress={(e) => e.key === 'Enter' && executeCommand()}
                        className="font-mono text-sm"
                      />
                      <Button onClick={executeCommand} size="sm">
                        Run
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Command History</Label>
                    <Textarea
                      value={commandHistory.join('\n')}
                      readOnly
                      className="font-mono text-sm h-32"
                      placeholder="Command output will appear here..."
                    />
                  </div>

                  <Alert>
                    <Shield className="w-4 h-4" />
                    <AlertDescription>
                      Commands execute with user-level permissions on the remote device.
                    </AlertDescription>
                  </Alert>
                </>
              ) : (
                <Alert>
                  <AlertTriangle className="w-4 h-4" />
                  <AlertDescription>
                    Connect to a device to access command terminal.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Screen Preview (Mock) */}
        {isConnected && screenStream && (
          <Card className="mt-8">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center">
                  <Monitor className="w-5 h-5 mr-2" />
                  Remote Desktop Preview
                </span>
                <Badge variant={controlActive ? 'default' : 'secondary'}>
                  {controlActive ? 'Control Active' : 'View Only'}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="bg-gray-900 rounded-lg aspect-video flex items-center justify-center text-white">
                <div className="text-center">
                  <Monitor className="w-16 h-16 mx-auto mb-4 opacity-50" />
                  <h3 className="text-xl font-semibold mb-2">Remote Desktop Stream</h3>
                  <p className="text-gray-400 mb-4">
                    Connected to: {connectedDevices.find(d => d.id === selectedDevice)?.name}
                  </p>
                  <p className="text-sm text-gray-500">
                    This would show the live desktop stream from the remote device.
                    <br />
                    Click anywhere to control the remote desktop when control is active.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Navigation */}
        <div className="text-center mt-8">
          <Button asChild variant="outline" className="mr-4">
            <a href="/remote-desktop-test">
              <ExternalLink className="w-4 h-4 mr-2" />
              Device Management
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

export default RemoteAgentTest;