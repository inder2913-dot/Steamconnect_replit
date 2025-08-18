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
  const [startPoint, setStartPoint] = useState<{x: number, y: number} | null>(null);
  const [currentPreview, setCurrentPreview] = useState<AnnotationData | null>(null);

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
    
    if (currentTool === 'pen' || currentTool === 'highlighter') {
      setCurrentPath([point]);
    } else {
      setStartPoint(point);
      setCurrentPreview(null);
    }
  }, [isInteractive, onAnnotationAdd, canvasToNormalized, currentTool]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDrawing || !isInteractive) return;
    
    const point = canvasToNormalized(e.clientX, e.clientY);
    
    if (currentTool === 'pen' || currentTool === 'highlighter') {
      setCurrentPath(prev => [...prev, point]);
    } else if (startPoint) {
      // Create preview for shapes
      const id = `preview-${Date.now()}`;
      let preview: AnnotationData;
      
      if (currentTool === 'circle') {
        const radius = Math.sqrt(Math.pow(point.x - startPoint.x, 2) + Math.pow(point.y - startPoint.y, 2));
        preview = {
          id,
          type: 'circle',
          center: startPoint,
          radius,
          color: currentColor,
          size: brushSize
        };
      } else if (currentTool === 'square') {
        const width = Math.abs(point.x - startPoint.x);
        const height = Math.abs(point.y - startPoint.y);
        preview = {
          id,
          type: 'square',
          startPoint: {
            x: Math.min(startPoint.x, point.x),
            y: Math.min(startPoint.y, point.y)
          },
          width,
          height,
          color: currentColor,
          size: brushSize
        };
      } else if (currentTool === 'arrow') {
        preview = {
          id,
          type: 'arrow',
          startPoint: startPoint,
          endPoint: point,
          color: currentColor,
          size: brushSize
        };
      } else {
        return;
      }
      
      setCurrentPreview(preview);
    }
  }, [isDrawing, isInteractive, canvasToNormalized, currentTool, startPoint, currentColor, brushSize]);

  const handleMouseUp = useCallback(() => {
    if (!isDrawing || !onAnnotationAdd) return;
    
    setIsDrawing(false);
    
    let annotation: AnnotationData | null = null;
    
    if (currentTool === 'pen' || currentTool === 'highlighter') {
      if (currentPath.length === 0) return;
      annotation = {
        id: `annotation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type: currentTool,
        points: currentPath,
        color: currentColor,
        size: brushSize
      };
      setCurrentPath([]);
    } else if (currentPreview) {
      annotation = {
        ...currentPreview,
        id: `annotation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      };
      setCurrentPreview(null);
    }
    
    setStartPoint(null);
    
    if (annotation) {
      onAnnotationAdd(annotation);
    }
  }, [isDrawing, onAnnotationAdd, currentPath, currentPreview, currentTool, currentColor, brushSize]);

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
        // Handle squares with normalized coordinates
        else if (annotation.type === 'square' && annotation.startPoint && annotation.width && annotation.height) {
          const { x, y } = normToCanvas(annotation.startPoint.x, annotation.startPoint.y, layout);
          const w = annotation.width * layout.vW * layout.scale;
          const h = annotation.height * layout.vH * layout.scale;
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.stroke();
        }
        // Handle arrows with normalized coordinates
        else if (annotation.type === 'arrow' && annotation.startPoint && annotation.endPoint) {
          const start = normToCanvas(annotation.startPoint.x, annotation.startPoint.y, layout);
          const end = normToCanvas(annotation.endPoint.x, annotation.endPoint.y, layout);
          
          // Draw arrow line
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.stroke();
          
          // Draw arrowhead
          const angle = Math.atan2(end.y - start.y, end.x - start.x);
          const headLength = 20 * (window.devicePixelRatio || 1);
          
          ctx.beginPath();
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(end.x - headLength * Math.cos(angle - Math.PI / 6), end.y - headLength * Math.sin(angle - Math.PI / 6));
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(end.x - headLength * Math.cos(angle + Math.PI / 6), end.y - headLength * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
        // Fallback to legacy pixel coordinates for backward compatibility
        else if (annotation.type === 'circle' && annotation.center && annotation.radius) {
          ctx.beginPath();
          ctx.arc(annotation.center.x, annotation.center.y, annotation.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      // Draw current path being drawn (real-time feedback for pen/highlighter)
      if (currentPath.length > 1) {
        ctx.strokeStyle = currentColor;
        ctx.lineWidth = brushSize * (window.devicePixelRatio || 1);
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

      // Draw current preview shape being drawn
      if (currentPreview) {
        ctx.strokeStyle = currentPreview.color || currentColor;
        ctx.lineWidth = (currentPreview.size || brushSize) * (window.devicePixelRatio || 1);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (currentPreview.type === 'circle' && currentPreview.center && currentPreview.radius) {
          const { x, y } = normToCanvas(currentPreview.center.x, currentPreview.center.y, layout);
          const r = currentPreview.radius * layout.vW * layout.scale;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.stroke();
        } else if (currentPreview.type === 'square' && currentPreview.startPoint && currentPreview.width && currentPreview.height) {
          const { x, y } = normToCanvas(currentPreview.startPoint.x, currentPreview.startPoint.y, layout);
          const w = currentPreview.width * layout.vW * layout.scale;
          const h = currentPreview.height * layout.vH * layout.scale;
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.stroke();
        } else if (currentPreview.type === 'arrow' && currentPreview.startPoint && currentPreview.endPoint) {
          const start = normToCanvas(currentPreview.startPoint.x, currentPreview.startPoint.y, layout);
          const end = normToCanvas(currentPreview.endPoint.x, currentPreview.endPoint.y, layout);
          
          // Draw arrow line
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.stroke();
          
          // Draw arrowhead
          const angle = Math.atan2(end.y - start.y, end.x - start.x);
          const headLength = 20 * (window.devicePixelRatio || 1);
          
          ctx.beginPath();
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(end.x - headLength * Math.cos(angle - Math.PI / 6), end.y - headLength * Math.sin(angle - Math.PI / 6));
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(end.x - headLength * Math.cos(angle + Math.PI / 6), end.y - headLength * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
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

  // Re-draw when annotations, current path, or preview change
  useEffect(() => {
    draw();
  }, [annotations, currentPath, currentPreview, draw]);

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