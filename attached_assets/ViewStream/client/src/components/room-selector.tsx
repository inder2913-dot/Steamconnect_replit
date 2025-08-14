import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { formatDistanceToNow } from 'date-fns';
import type { Room } from '@shared/schema';

interface RoomSelectorProps {
  onRoomSelect: (room: Room) => void;
  selectedRoom: Room | null;
  onJoinRoom: (room: Room) => void;
  isConnecting?: boolean;
}

export default function RoomSelector({ onRoomSelect, selectedRoom, onJoinRoom, isConnecting }: RoomSelectorProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: rooms, isLoading, error } = useQuery({
    queryKey: ['/api/rooms'],
    refetchInterval: 3000, // Refresh every 3 seconds
  });

  const deleteRoomMutation = useMutation({
    mutationFn: async (roomId: string) => {
      const response = await fetch(`/api/rooms/${roomId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Failed to delete room');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/rooms'] });
      toast({
        title: "Room Deleted",
        description: "Room has been removed successfully",
        variant: "default"
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete room",
        variant: "destructive"
      });
    }
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-gray-700">Available Rooms</h3>
        <div className="grid gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-gray-100 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <i className="fas fa-exclamation-triangle text-2xl text-red-500 mb-2"></i>
        <p className="text-gray-600">Failed to load rooms</p>
        <Button 
          onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/rooms'] })}
          variant="outline" 
          className="mt-2"
        >
          <i className="fas fa-sync-alt mr-2"></i>Retry
        </Button>
      </div>
    );
  }

  const activeRooms = (rooms as Room[])?.filter((room: Room) => room.isActive) || [];

  if (activeRooms.length === 0) {
    return (
      <div className="text-center py-8">
        <i className="fas fa-video-slash text-4xl text-gray-400 mb-4"></i>
        <h3 className="text-lg font-medium text-gray-700 mb-2">No Active Rooms</h3>
        <p className="text-gray-500 mb-4">
          Users need to start sharing their camera to create rooms.
        </p>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-700">
          <i className="fas fa-info-circle mr-2"></i>
          Rooms appear here automatically when users begin camera sharing
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-700">
          <i className="fas fa-list mr-2 text-gray-400"></i>
          Available Rooms ({activeRooms.length})
        </h3>
        <Button 
          onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/rooms'] })}
          variant="outline" 
          size="sm"
          data-testid="button-refresh-rooms"
        >
          <i className="fas fa-sync-alt mr-2"></i>Refresh
        </Button>
      </div>

      <div className="grid gap-3 max-h-96 overflow-y-auto">
        {activeRooms.map((room: Room) => (
          <Card 
            key={room.id} 
            className={`cursor-pointer transition-all hover:shadow-md ${
              selectedRoom?.id === room.id 
                ? 'ring-2 ring-primary border-primary' 
                : 'border-gray-200 hover:border-gray-300'
            }`}
            onClick={() => onRoomSelect(room)}
            data-testid={`room-card-${room.id}`}
          >
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-gray-800">
                  {room.name}
                </CardTitle>
                <div className="flex items-center space-x-2">
                  {room.hasUserSharing && (
                    <div className="flex items-center text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
                      <div className="w-2 h-2 bg-green-400 rounded-full mr-1 animate-pulse"></div>
                      Live
                    </div>
                  )}
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      onJoinRoom(room);
                    }}
                    variant="default"
                    size="sm"
                    disabled={isConnecting}
                    data-testid={`button-join-${room.id}`}
                    className="text-xs px-3 py-1 bg-primary hover:bg-primary/90"
                  >
                    <i className="fas fa-sign-in-alt mr-1"></i>
                    {isConnecting ? 'Joining...' : 'Join'}
                  </Button>
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteRoomMutation.mutate(room.id);
                    }}
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-gray-400 hover:text-red-500"
                    data-testid={`button-delete-room-${room.id}`}
                  >
                    <i className="fas fa-trash text-xs"></i>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="space-y-2">
                {room.description && (
                  <CardDescription className="text-xs text-gray-500">
                    {room.description}
                  </CardDescription>
                )}
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <div className="flex items-center space-x-3">
                    <span className="flex items-center">
                      <i className="fas fa-door-open mr-1"></i>
                      ID: {room.id}
                    </span>
                    <span className="flex items-center">
                      <i className="fas fa-users mr-1"></i>
                      {room.adminCount} admin{parseInt(room.adminCount || "0") !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <span className="flex items-center">
                    <i className="fas fa-clock mr-1"></i>
                    {room.createdAt ? formatDistanceToNow(new Date(room.createdAt), { addSuffix: true }) : 'Unknown'}
                  </span>
                </div>
                <div className="flex items-center space-x-1">
                  <div className={`w-2 h-2 rounded-full ${
                    room.hasUserSharing ? 'bg-green-400' : 'bg-gray-400'
                  }`}></div>
                  <span className="text-xs text-gray-500">
                    {room.hasUserSharing ? 'User currently sharing' : 'No active sharing'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}