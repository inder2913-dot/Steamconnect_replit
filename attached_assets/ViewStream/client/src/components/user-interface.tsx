import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useWebRTC } from '@/hooks/use-webrtc';
import { useMutation, useQueryClient } from '@tanstack/react-query';

export default function UserInterface() {
  const [room, setRoom] = useState('');
  const [isSharing, setIsSharing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('Disconnected');
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const {
    localStream,
    isConnected,
    startSharing: startWebRTCSharing,
    stopSharing: stopWebRTCSharing,
    error
  } = useWebRTC();

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    setConnectionStatus(isConnected ? 'Connected' : 'Disconnected');
  }, [isConnected]);

  useEffect(() => {
    if (error) {
      toast({
        title: "Error",
        description: error,
        variant: "destructive"
      });
    }
  }, [error, toast]);

  const generateRoomId = () => {
    const randomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    setRoom(`ROOM-${randomId}`);
  };

  const createRoomMutation = useMutation({
    mutationFn: async (roomData: { id: string; name: string; description: string }) => {
      const response = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(roomData),
      });
      if (!response.ok) {
        throw new Error('Failed to create room');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/rooms'] });
      toast({
        title: "Room Created",
        description: `Room ${room} has been created successfully!`,
        variant: "default"
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to create room",
        variant: "destructive"
      });
    }
  });

  const createRoom = () => {
    if (!room.trim()) {
      toast({
        title: "Room ID Required",
        description: "Please enter a room ID first",
        variant: "destructive"
      });
      return;
    }

    createRoomMutation.mutate({
      id: room,
      name: `Room ${room}`,
      description: 'User-created room'
    });
  };

  const handleStartSharing = async () => {
    console.log('handleStartSharing called with room:', room);
    if (!room.trim()) {
      toast({
        title: "Room Required",
        description: "Please enter a room ID or generate one",
        variant: "destructive"
      });
      return;
    }

    try {
      console.log('Starting WebRTC sharing for room:', room);
      await startWebRTCSharing(room, 'user');
      setIsSharing(true);
      toast({
        title: "Success",
        description: `Camera sharing started in room: ${room}`,
        variant: "default"
      });
      console.log('Successfully started sharing in room:', room);
    } catch (err) {
      console.error('Failed to start sharing:', err);
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to start sharing",
        variant: "destructive"
      });
    }
  };

  const handleStopSharing = () => {
    stopWebRTCSharing();
    setIsSharing(false);
    toast({
      title: "Stopped",
      description: "Camera sharing stopped",
      variant: "default"
    });
  };

  const testCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      toast({
        title: "Camera Test",
        description: "Camera is working properly",
        variant: "default"
      });
      // Stop test stream after 3 seconds
      setTimeout(() => {
        stream.getTracks().forEach(track => track.stop());
        if (localVideoRef.current && !localStream) {
          localVideoRef.current.srcObject = null;
        }
      }, 3000);
    } catch (err) {
      toast({
        title: "Camera Error",
        description: "Camera access denied or unavailable",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
      {/* User Header */}
      <div className="bg-gradient-to-r from-primary to-blue-600 text-white p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold mb-2">Share Your Camera</h2>
            <p className="text-blue-100">Grant access to share your camera feed with an admin</p>
          </div>
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2">
              <div className={`w-3 h-3 rounded-full animate-pulse ${
                isSharing ? 'bg-green-400' : 'bg-red-400'
              }`}></div>
              <span className="text-sm font-medium">
                {isSharing ? 'Camera Active' : 'Camera Off'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-6">
        {/* Consent Notice */}
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
          <div className="flex items-start space-x-3">
            <i className="fas fa-exclamation-triangle text-amber-500 mt-1"></i>
            <div>
              <h3 className="font-semibold text-amber-800 mb-1">Privacy Notice</h3>
              <p className="text-sm text-amber-700">
                Your camera will only be shared after you explicitly click "Start Sharing". 
                You can stop sharing at any time. A visual indicator shows when your camera is active.
              </p>
            </div>
          </div>
        </div>

        {/* Room Configuration */}
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          <div>
            <Label className="block text-sm font-semibold text-gray-700 mb-2">
              <i className="fas fa-door-open mr-2 text-gray-400"></i>Room ID
            </Label>
            <div className="flex space-x-2">
              <Input 
                type="text" 
                placeholder="e.g., ROOM-ABC123"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                data-testid="input-room"
                className="flex-1"
              />
              <Button
                onClick={generateRoomId}
                variant="outline"
                className="px-3"
                data-testid="button-generate-room"
                title="Generate random room ID"
              >
                <i className="fas fa-random"></i>
              </Button>
            </div>
            <div className="flex space-x-2 mt-2">
              <Button
                onClick={createRoom}
                variant="secondary"
                size="sm"
                disabled={!room.trim() || isSharing || createRoomMutation.isPending}
                data-testid="button-create-room"
                className="text-sm"
              >
                <i className="fas fa-plus mr-2"></i>
                {createRoomMutation.isPending ? 'Creating...' : 'Create Room'}
              </Button>
              <p className="text-xs text-gray-500 mt-1 flex-1">Share this room ID with the admin</p>
            </div>
          </div>
          <div className="flex items-end">
            <div className="w-full">
              <Label className="block text-sm font-semibold text-gray-700 mb-2">
                <i className="fas fa-cog mr-2 text-gray-400"></i>Connection Status
              </Label>
              <div className="flex items-center space-x-2 px-4 py-3 bg-gray-50 rounded-lg">
                <div className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-green-400' : 'bg-gray-400'
                }`}></div>
                <span className="text-sm text-gray-600" data-testid="text-connection-status">
                  {connectionStatus}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Video Container */}
        <div className="mb-6">
          <Label className="block text-sm font-semibold text-gray-700 mb-3">
            <i className="fas fa-video mr-2 text-gray-400"></i>Your Camera View
          </Label>
          <div className="relative bg-gray-900 rounded-xl overflow-hidden aspect-video">
            {/* Camera preview placeholder */}
            {!localStream && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center text-gray-400">
                  <i className="fas fa-video-slash text-4xl mb-3"></i>
                  <p className="text-lg font-medium">Camera Not Active</p>
                  <p className="text-sm">Click "Start Sharing" to begin</p>
                </div>
              </div>
            )}
            
            <video 
              ref={localVideoRef}
              autoPlay 
              muted 
              playsInline 
              className={`w-full h-full object-cover ${localStream ? 'block' : 'hidden'}`}
              data-testid="video-local"
            />
            
            {/* Recording indicator */}
            <div className={`absolute top-4 right-4 bg-red-500 text-white px-3 py-1 rounded-full text-xs font-medium transition-opacity ${
              isSharing ? 'opacity-100' : 'opacity-0'
            }`}>
              <i className="fas fa-circle text-red-300 mr-1 animate-pulse"></i>
              LIVE
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button 
            onClick={handleStartSharing}
            disabled={isSharing}
            className="flex-1 bg-success hover:bg-green-600 text-white font-semibold py-3 px-6 disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="button-start-sharing"
          >
            <i className="fas fa-play mr-2"></i>
            Start Sharing
          </Button>
          <Button 
            onClick={handleStopSharing}
            disabled={!isSharing}
            variant="destructive"
            className="flex-1 font-semibold py-3 px-6 disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="button-stop-sharing"
          >
            <i className="fas fa-stop mr-2"></i>
            Stop Sharing
          </Button>
          <Button 
            onClick={testCamera}
            variant="secondary"
            className="font-semibold py-3 px-6"
            data-testid="button-test-camera"
          >
            <i className="fas fa-camera mr-2"></i>
            Test Camera
          </Button>
        </div>

        {/* Tips Section */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h3 className="font-semibold text-blue-800 mb-2">
            <i className="fas fa-lightbulb mr-2"></i>Quick Tips
          </h3>
          <ul className="text-sm text-blue-700 space-y-1">
            <li>• Ensure your camera is connected and working</li>
            <li>• Use a unique room ID for each session</li>
            <li>• Green indicator means your camera is active</li>
            <li>• You can stop sharing at any time</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
