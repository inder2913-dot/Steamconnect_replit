import { useRef, useEffect, useState, forwardRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface VideoStreamProps {
  stream?: MediaStream | null;
  isLocal?: boolean;
  isFrozen?: boolean;
  onFreeze?: (frozen: boolean) => void;
  onSnapshot?: () => void;
  className?: string;
  showControls?: boolean;
}

export const VideoStream = forwardRef<HTMLVideoElement, VideoStreamProps>(({
  stream,
  isLocal = false,
  isFrozen = false,
  onFreeze,
  onSnapshot,
  className,
  showControls = false
}, ref) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [connectionQuality, setConnectionQuality] = useState<'excellent' | 'good' | 'poor'>('excellent');
  const [resolution, setResolution] = useState('1920×1080');

  useEffect(() => {
    const video = videoRef.current;
    if (video && stream) {
      video.srcObject = stream;
    }
    
    return () => {
      if (video) {
        video.srcObject = null;
      }
    };
  }, [stream]);

  // Mock connection quality monitoring
  useEffect(() => {
    const interval = setInterval(() => {
      const qualities = ['excellent', 'good', 'poor'] as const;
      setConnectionQuality(qualities[Math.floor(Math.random() * 3)]);
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  const getQualityColor = (quality: string) => {
    switch (quality) {
      case 'excellent': return 'bg-green-500';
      case 'good': return 'bg-yellow-500';
      case 'poor': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  return (
    <div className={cn('relative bg-black rounded-lg overflow-hidden', className)}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className="w-full h-full object-cover"
        data-testid={isLocal ? "local-video" : "remote-video"}
      />

      {/* Frozen Screen Overlay */}
      {isFrozen && (
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center">
          <div className="text-center text-white">
            <div className="text-3xl mb-2">⏸️</div>
            <p className="text-lg font-medium">Screen Frozen</p>
            <p className="text-sm opacity-75">
              {isLocal ? 'Technician is adding instructions' : 'Adding instructions...'}
            </p>
          </div>
        </div>
      )}

      {/* Video Controls Overlay */}
      {showControls && (
        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Button
              size="sm"
              className="w-12 h-12 bg-black/50 backdrop-blur-sm text-white border-none hover:bg-black/70"
              onClick={() => onFreeze?.(!isFrozen)}
              data-testid="freeze-button"
            >
              {isFrozen ? '▶️' : '⏸️'}
            </Button>
            <Button
              size="sm"
              className="w-12 h-12 bg-black/50 backdrop-blur-sm text-white border-none hover:bg-black/70"
              onClick={onSnapshot}
              data-testid="snapshot-button"
            >
              📷
            </Button>
          </div>

          <div className="flex items-center space-x-2 bg-black/50 backdrop-blur-sm px-3 py-2 rounded-lg">
            <div className="flex items-center space-x-1">
              <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              <span className="text-white text-sm">Live</span>
            </div>
            <div className="text-white text-sm">{resolution}</div>
          </div>
        </div>
      )}

      {/* Connection Quality Indicator */}
      <div className="absolute top-4 right-4">
        <Badge
          variant="secondary"
          className={cn(
            'text-white border-none',
            getQualityColor(connectionQuality)
          )}
        >
          📶 {connectionQuality}
        </Badge>
      </div>

      {/* No Stream Placeholder */}
      {!stream && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center text-white">
            <div className="text-4xl mb-4 opacity-50">📹</div>
            <p className="text-lg">Waiting for video stream...</p>
          </div>
        </div>
      )}
    </div>
  );
});

VideoStream.displayName = 'VideoStream';