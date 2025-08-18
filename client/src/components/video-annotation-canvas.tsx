import { useRef, useEffect, useCallback, useState } from 'react';
import { AnnotationData } from './annotation-canvas';

// Video layout information for coordinate transformations
interface VideoLayout {
  elX: number; elY: number; elW: number; elH: number;
  vW: number; vH: number;
  scale: number;
  dx: number;
  dy: number;
}

// Get how the intrinsic video is drawn into the <video> element
function getContainLayout(videoEl: HTMLVideoElement): VideoLayout {
  const rect = videoEl.getBoundingClientRect();
  const vW = videoEl.videoWidth || 1;
  const vH = videoEl.videoHeight || 1;
  const elW = rect.width;
  const elH = rect.height;

  const scale = Math.min(elW / vW, elH / vH);
  const drawW = vW * scale;
  const drawH = vH * scale;
  const dx = (elW - drawW) / 2;
  const dy = (elH - drawH) / 2;

  return { elX: rect.left, elY: rect.top, elW, elH, vW, vH, scale, dx, dy };
}

// Norm → local canvas (CSS pixels), honoring letterboxing and scale
function normToCanvas(nx: number, ny: number, layout: VideoLayout) {
  const x = layout.dx + nx * layout.vW * layout.scale;
  const y = layout.dy + ny * layout.vH * layout.scale;
  return { x, y };
}

// Normalized radius to canvas pixels
function normRadiusToCanvas(nr: number, layout: VideoLayout) {
  return nr * layout.vW * layout.scale;
}

interface VideoAnnotationCanvasProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  annotations: AnnotationData[];
  className?: string;
  // Interactive mode props (for agent)
  isInteractive?: boolean;
  currentTool?: 'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text' | 'move';
  currentColor?: string;
  brushSize?: number;
  onAnnotationAdd?: (annotation: AnnotationData) => void;
}

export function VideoAnnotationCanvas({
  videoRef,
  annotations,
  className = "",
  isInteractive = false,
  currentTool = 'pen',
  currentColor = '#ff0000',
  brushSize = 3,
  onAnnotationAdd
}: VideoAnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<{x: number, y: number}[]>([]);

  // Convert canvas coordinates to normalized coordinates (0-1)
  const canvasToNormalized = useCallback((clientX: number, clientY: number): {x: number, y: number} => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return {x: 0, y: 0};

    const layout = getContainLayout(video);
    const rect = canvas.getBoundingClientRect();
    
    // Get coordinates relative to canvas
    const canvasX = clientX - rect.left;
    const canvasY = clientY - rect.top;
    
    // Convert to video coordinates, accounting for letterboxing
    const videoX = (canvasX - layout.dx) / (layout.scale * layout.vW);
    const videoY = (canvasY - layout.dy) / (layout.scale * layout.vH);
    
    // Clamp to [0, 1] range
    return {
      x: Math.max(0, Math.min(1, videoX)),
      y: Math.max(0, Math.min(1, videoY))
    };
  }, [videoRef]);

  // Handle mouse events for interactive annotation
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (!isInteractive || !onAnnotationAdd) return;
    
    setIsDrawing(true);
    const point = canvasToNormalized(e.clientX, e.clientY);
    setCurrentPath([point]);
  }, [isInteractive, onAnnotationAdd, canvasToNormalized]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDrawing || !isInteractive) return;
    
    const point = canvasToNormalized(e.clientX, e.clientY);
    setCurrentPath(prev => [...prev, point]);
  }, [isDrawing, isInteractive, canvasToNormalized]);

  const handleMouseUp = useCallback(() => {
    if (!isDrawing || !onAnnotationAdd || currentPath.length === 0) return;
    
    setIsDrawing(false);
    
    // Create annotation with normalized coordinates
    const annotation: AnnotationData = {
      id: `annotation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type: currentTool === 'pen' ? 'pen' : currentTool === 'highlighter' ? 'highlighter' : 'pen',
      points: currentPath,
      color: currentColor,
      size: brushSize
    };
    
    onAnnotationAdd(annotation);
    setCurrentPath([]);
  }, [isDrawing, onAnnotationAdd, currentPath, currentTool, currentColor, brushSize]);

  // Keep canvas sized to the video element and HiDPI-safe
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const rect = video.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    // CSS size matches video element
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    // Backing store size accounts for device pixel ratio
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr); // All drawing now uses CSS pixels
    }
  }, [videoRef]);

  // Draw annotations with proper coordinate transformation
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    try {
      const layout = getContainLayout(video);

      annotations.forEach(annotation => {
        ctx.strokeStyle = annotation.color;
        ctx.fillStyle = annotation.color;
        ctx.lineWidth = annotation.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Handle normalized coordinates (preferred)
        if (annotation.type === 'circle' && annotation.nx != null && annotation.ny != null && annotation.nr != null) {
          const { x, y } = normToCanvas(annotation.nx, annotation.ny, layout);
          const r = normRadiusToCanvas(annotation.nr, layout);

          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Fallback to legacy pixel coordinates for backward compatibility
        else if (annotation.type === 'circle' && annotation.center && annotation.radius) {
          ctx.beginPath();
          ctx.arc(annotation.center.x, annotation.center.y, annotation.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Add support for other annotation types here...
      });

      // Draw current path being drawn (real-time feedback)
      if (currentPath.length > 1) {
        ctx.strokeStyle = currentColor;
        ctx.lineWidth = brushSize * pixelRatio;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        ctx.beginPath();
        currentPath.forEach((point, i) => {
          const { x, y } = normToCanvas(point.x, point.y, layout);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    } catch (error) {
      console.warn('Error drawing annotations:', error);
    }
  }, [videoRef, annotations, currentPath, currentColor, brushSize]);

  // Setup canvas and event listeners
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onLoaded = () => {
      resizeCanvas();
      draw();
    };

    const onResize = () => {
      resizeCanvas();
      draw();
    };

    video.addEventListener('loadedmetadata', onLoaded);
    window.addEventListener('resize', onResize);

    // Initial setup
    if (video.readyState >= 1) { // HAVE_METADATA or higher
      onLoaded();
    }

    return () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      window.removeEventListener('resize', onResize);
    };
  }, [videoRef, resizeCanvas, draw]);

  // Re-draw when annotations or current path change
  useEffect(() => {
    draw();
  }, [annotations, currentPath, draw]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 ${isInteractive ? 'pointer-events-auto' : 'pointer-events-none'} ${className}`}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        pointerEvents: isInteractive ? 'auto' : 'none',
        cursor: isInteractive ? 'crosshair' : 'default'
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    />
  );
}