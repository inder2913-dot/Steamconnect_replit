import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useWebRTC } from '@/hooks/use-webrtc';
import RoomSelector from '@/components/room-selector';
import type { Room } from '@shared/schema';

export default function AdminInterface() {
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [manualRoom, setManualRoom] = useState('');
  const [token, setToken] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [sessionDuration, setSessionDuration] = useState('00:00:00');
  const [connectionQuality, setConnectionQuality] = useState('Excellent');
  const [activeUsers, setActiveUsers] = useState(0);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [useManualEntry, setUseManualEntry] = useState(false);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const { toast } = useToast();
  
  const {
    remoteStream,
    isConnected: webrtcConnected,
    joinRoom,
    leaveRoom,
    error
  } = useWebRTC();

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    setIsConnected(webrtcConnected);
    if (webrtcConnected) {
      setActiveUsers(1);
      setSessionStartTime(Date.now());
    } else {
      setActiveUsers(0);
      setSessionStartTime(null);
    }
  }, [webrtcConnected]);

  useEffect(() => {
    if (error) {
      toast({
        title: "Error",
        description: error,
        variant: "destructive"
      });
    }
  }, [error, toast]);

  // Session duration timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    
    if (sessionStartTime) {
      interval = setInterval(() => {
        const elapsed = Date.now() - sessionStartTime;
        const hours = Math.floor(elapsed / 3600000);
        const minutes = Math.floor((elapsed % 3600000) / 60000);
        const seconds = Math.floor((elapsed % 60000) / 1000);
        setSessionDuration(
          `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
        );
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [sessionStartTime]);

  const handleJoinRoom = async () => {
    const roomId = useManualEntry ? manualRoom : selectedRoom?.id;
    
    if (!roomId?.trim()) {
      toast({
        title: "Room Required",
        description: useManualEntry ? "Please enter a room ID" : "Please select a room",
        variant: "destructive"
      });
      return;
    }

    try {
      await joinRoom(roomId, 'admin', token || undefined);
      toast({
        title: "Success",
        description: `Joined room: ${roomId}`,
        variant: "default"
      });
    } catch (err) {
      console.error('Failed to join room:', err);
    }
  };

  const handleRoomSelect = (room: Room) => {
    setSelectedRoom(room);
    setUseManualEntry(false);
  };

  const handleDirectJoinRoom = async (room: Room) => {
    if (isConnected) {
      toast({
        title: "Already Connected",
        description: "Please disconnect from current room before joining another",
        variant: "default"
      });
      return;
    }

    try {
      setSelectedRoom(room);
      await joinRoom(room.id, 'admin', token || undefined);
      toast({
        title: "Success",
        description: `Joined room: ${room.id}`,
        variant: "default"
      });
    } catch (err) {
      console.error('Failed to join room:', err);
      toast({
        title: "Connection Failed",
        description: "Unable to join room",
        variant: "destructive"
      });
    }
  };

  const handleLeaveRoom = () => {
    leaveRoom();
    setSessionStartTime(null);
    toast({
      title: "Left Room",
      description: "Disconnected from room",
      variant: "default"
    });
  };

  const refreshConnection = () => {
    const roomId = useManualEntry ? manualRoom : selectedRoom?.id;
    if (roomId) {
      handleLeaveRoom();
      setTimeout(() => {
        handleJoinRoom();
      }, 1000);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
      {/* Admin Header */}
      <div className="bg-gradient-to-r from-gray-800 to-gray-900 text-white p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold mb-2">Admin Dashboard</h2>
            <p className="text-gray-300">Monitor user camera feeds</p>
          </div>
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2 bg-gray-700 px-3 py-2 rounded-lg">
              <i className="fas fa-shield-alt text-green-400"></i>
              <span className="text-sm font-medium">Authenticated</span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-6">
        {/* Room Selection Section */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-700">Select Room</h3>
            <div className="flex items-center space-x-2">
              <Button
                onClick={() => setUseManualEntry(!useManualEntry)}
                variant={useManualEntry ? "default" : "outline"}
                size="sm"
                data-testid="button-toggle-manual"
              >
                <i className={`fas ${useManualEntry ? 'fa-list' : 'fa-keyboard'} mr-2`}></i>
                {useManualEntry ? 'Use Room List' : 'Manual Entry'}
              </Button>
            </div>
          </div>

          {useManualEntry ? (
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label className="block text-sm font-semibold text-gray-700 mb-2">
                  <i className="fas fa-door-open mr-2 text-gray-400"></i>Room ID
                </Label>
                <Input 
                  type="text" 
                  placeholder="Enter room ID to join"
                  value={manualRoom}
                  onChange={(e) => setManualRoom(e.target.value)}
                  data-testid="input-admin-room"
                />
              </div>
              <div>
                <Label className="block text-sm font-semibold text-gray-700 mb-2">
                  <i className="fas fa-key mr-2 text-gray-400"></i>Admin Token (Optional)
                </Label>
                <Input 
                  type="password" 
                  placeholder="Authentication token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  data-testid="input-admin-token"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <RoomSelector 
                onRoomSelect={handleRoomSelect} 
                selectedRoom={selectedRoom}
                onJoinRoom={handleDirectJoinRoom}
                isConnecting={isConnected}
              />
              {selectedRoom && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-blue-800">Selected Room: {selectedRoom.name}</h4>
                      <p className="text-sm text-blue-600">ID: {selectedRoom.id}</p>
                      {selectedRoom.description && (
                        <p className="text-sm text-blue-600">{selectedRoom.description}</p>
                      )}
                    </div>
                    <div className="flex items-center space-x-2">
                      {selectedRoom.hasUserSharing && (
                        <div className="flex items-center text-sm text-green-600">
                          <div className="w-2 h-2 bg-green-400 rounded-full mr-1 animate-pulse"></div>
                          Live Feed Available
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-3">
                    <Label className="block text-sm font-semibold text-gray-700 mb-2">
                      <i className="fas fa-key mr-2 text-gray-400"></i>Admin Token (Optional)
                    </Label>
                    <Input 
                      type="password" 
                      placeholder="Authentication token"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      data-testid="input-admin-token"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Connection Status */}
        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className={`w-3 h-3 rounded-full ${
                isConnected ? 'bg-green-400' : 'bg-gray-400'
              }`}></div>
              <span className="font-medium text-gray-700">Connection Status</span>
            </div>
            <div className="text-sm text-gray-600">
              <span data-testid="text-admin-connection-status">
                {isConnected ? 'Connected' : 'Waiting to connect...'}
              </span>
            </div>
          </div>
        </div>

        {/* Video Feed */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <Label className="block text-sm font-semibold text-gray-700">
              <i className="fas fa-desktop mr-2 text-gray-400"></i>Live Feed
            </Label>
            <div className="flex items-center space-x-2">
              <button className="text-sm text-gray-500 hover:text-gray-700">
                <i className="fas fa-expand-arrows-alt mr-1"></i>Fullscreen
              </button>
              <button className="text-sm text-gray-500 hover:text-gray-700">
                <i className="fas fa-volume-up mr-1"></i>Audio
              </button>
            </div>
          </div>
          
          <div className="relative bg-gray-900 rounded-xl overflow-hidden aspect-video">
            {/* No feed placeholder */}
            {!remoteStream && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center text-gray-400">
                  <i className="fas fa-satellite-dish text-4xl mb-3"></i>
                  <p className="text-lg font-medium">No Active Feed</p>
                  <p className="text-sm">Waiting for user to start sharing</p>
                </div>
              </div>
            )}
            
            <video 
              ref={remoteVideoRef}
              autoPlay 
              playsInline 
              className={`w-full h-full object-cover ${remoteStream ? 'block' : 'hidden'}`}
              data-testid="video-remote"
            />

            {/* Feed info overlay */}
            <div className="absolute bottom-4 left-4 bg-black bg-opacity-75 text-white px-3 py-2 rounded-lg text-sm">
              <div className="flex items-center space-x-2">
                <div className={`w-2 h-2 rounded-full animate-pulse ${
                  remoteStream ? 'bg-green-400' : 'bg-gray-400'
                }`}></div>
                <span data-testid="text-feed-info">
                  {remoteStream ? 'Live feed active' : 'No feed'}
                </span>
              </div>
            </div>

            {/* Recording controls overlay */}
            <div className="absolute top-4 right-4 flex space-x-2">
              <button className="bg-black bg-opacity-75 text-white p-2 rounded-lg hover:bg-opacity-90 transition-all">
                <i className="fas fa-camera text-sm"></i>
              </button>
              <button className="bg-black bg-opacity-75 text-white p-2 rounded-lg hover:bg-opacity-90 transition-all">
                <i className="fas fa-video text-sm"></i>
              </button>
            </div>
          </div>
        </div>

        {/* Admin Controls */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <Button 
            onClick={handleJoinRoom}
            className="flex-1 bg-primary hover:bg-blue-700 text-white font-semibold py-3 px-6"
            data-testid="button-join-room"
          >
            <i className="fas fa-sign-in-alt mr-2"></i>
            Join Room
          </Button>
          <Button 
            onClick={handleLeaveRoom}
            variant="secondary"
            className="flex-1 font-semibold py-3 px-6"
            data-testid="button-leave-room"
          >
            <i className="fas fa-sign-out-alt mr-2"></i>
            Leave Room
          </Button>
          <Button 
            onClick={refreshConnection}
            variant="secondary"
            className="font-semibold py-3 px-6"
            data-testid="button-refresh"
          >
            <i className="fas fa-sync-alt mr-2"></i>
            Refresh
          </Button>
        </div>

        {/* Session Info */}
        <div className="grid md:grid-cols-3 gap-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center space-x-2 mb-2">
              <i className="fas fa-clock text-blue-500"></i>
              <span className="font-semibold text-blue-800">Session Duration</span>
            </div>
            <p className="text-2xl font-bold text-blue-600" data-testid="text-session-duration">
              {sessionDuration}
            </p>
          </div>
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-center space-x-2 mb-2">
              <i className="fas fa-signal text-green-500"></i>
              <span className="font-semibold text-green-800">Connection Quality</span>
            </div>
            <p className="text-2xl font-bold text-green-600" data-testid="text-connection-quality">
              {connectionQuality}
            </p>
          </div>
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
            <div className="flex items-center space-x-2 mb-2">
              <i className="fas fa-users text-purple-500"></i>
              <span className="font-semibold text-purple-800">Active Users</span>
            </div>
            <p className="text-2xl font-bold text-purple-600" data-testid="text-active-users">
              {activeUsers}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
