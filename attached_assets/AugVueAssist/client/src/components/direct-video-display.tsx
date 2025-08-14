import { useEffect, useRef } from 'react';

interface DirectVideoDisplayProps {
  stream: MediaStream | null;
  className?: string;
}

export function DirectVideoDisplay({ stream, className = "" }: DirectVideoDisplayProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    console.log('DirectVideoDisplay: Stream changed:', !!stream);
    
    if (videoRef.current && stream) {
      console.log('DirectVideoDisplay: Setting srcObject and playing video');
      videoRef.current.srcObject = stream;
      
      const playVideo = async () => {
        try {
          await videoRef.current!.play();
          console.log('✅ Video playing successfully');
        } catch (error) {
          console.warn('Video autoplay blocked:', error);
        }
      };
      
      playVideo();
    } else if (videoRef.current && !stream) {
      console.log('DirectVideoDisplay: Clearing video srcObject');
      videoRef.current.srcObject = null;
    }
  }, [stream]);

  if (!stream) {
    return (
      <div className={`flex items-center justify-center bg-gray-900 ${className}`}>
        <div className="text-center text-gray-400">
          <div className="w-16 h-16 mx-auto mb-4 bg-gray-800 rounded-full flex items-center justify-center">
            <i className="fas fa-video text-2xl"></i>
          </div>
          <p className="text-lg font-medium">Waiting for video stream</p>
          <p className="text-sm">User needs to join and allow camera access</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={false}
        className="w-full h-full object-cover bg-black"
        data-testid="direct-remote-video"
      />
      <div className="absolute top-2 right-2 bg-red-500 px-2 py-1 rounded-sm text-xs text-white font-medium">
        LIVE
      </div>
      <div className="absolute bottom-2 left-2 bg-black/50 px-2 py-1 rounded-sm text-xs text-white">
        Remote Stream Active
      </div>
    </div>
  );
}