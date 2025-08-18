import { useRef, useEffect, useCallback } from 'react';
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
}

export function VideoAnnotationCanvas({
  videoRef,
  annotations,
  className = ""
}: VideoAnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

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
    
    console.log('🎥 VideoAnnotationCanvas: Drawing', annotations.length, 'annotations');
    if (annotations.length > 0) {
      console.log('🎥 VideoAnnotationCanvas: Annotation types:', annotations.map(a => ({ type: a.type, number: a.number })));
    }
    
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
        // Pen and highlighter with normalized coordinates (preferred)
        else if ((annotation.type === 'pen' || annotation.type === 'highlighter') && annotation.points) {
          if (annotation.points.length > 0) {
            // Apply transparency for highlighter tool, solid for pen tool
            const originalTool = (annotation as any).originalTool || annotation.type;
            if (originalTool === 'highlighter') {
              ctx.globalAlpha = 0.5; // Make highlighter transparent
            } else {
              ctx.globalAlpha = 1.0; // Make pen solid
            }
            
            ctx.beginPath();
            annotation.points.forEach((point, i) => {
              // Check if we have normalized coordinates
              if ((point as any).nx != null && (point as any).ny != null) {
                const { x, y } = normToCanvas((point as any).nx, (point as any).ny, layout);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              } else {
                // Fallback to legacy coordinate scaling
                const scaleX = (layout.vW * layout.scale) / (video.videoWidth || 1);
                const scaleY = (layout.vH * layout.scale) / (video.videoHeight || 1);
                const x = layout.dx + (point.x * scaleX);
                const y = layout.dy + (point.y * scaleY);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
            });
            ctx.stroke();
            ctx.globalAlpha = 1.0; // Reset alpha for other annotations
          }
        }
        // Square with normalized coordinates (preferred)
        else if (annotation.type === 'square' && annotation.startPoint && annotation.width != null && annotation.height != null) {
          // Check if we have normalized coordinates
          if (annotation.nStartX != null && annotation.nStartY != null && annotation.nWidth != null && annotation.nHeight != null) {
            const { x, y } = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
            const width = annotation.nWidth * layout.vW * layout.scale;
            const height = annotation.nHeight * layout.vH * layout.scale;
            ctx.beginPath();
            ctx.rect(x, y, width, height);
            ctx.stroke();
          } else {
            // Fallback to legacy coordinate scaling
            const scaleX = (layout.vW * layout.scale) / (video.videoWidth || 1);
            const scaleY = (layout.vH * layout.scale) / (video.videoHeight || 1);
            const x = layout.dx + (annotation.startPoint.x * scaleX);
            const y = layout.dy + (annotation.startPoint.y * scaleY);
            const width = annotation.width * scaleX;
            const height = annotation.height * scaleY;
            ctx.beginPath();
            ctx.rect(x, y, width, height);
            ctx.stroke();
          }
        }
        // Arrow (regular and numbered) with normalized coordinates (preferred)
        else if ((annotation.type === 'arrow' || annotation.type === 'numbered-arrow') && annotation.startPoint && annotation.endPoint) {
          let startX, startY, endX, endY;
          
          // Check if we have normalized coordinates
          if (annotation.nStartX != null && annotation.nStartY != null && annotation.nEndX != null && annotation.nEndY != null) {
            const start = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
            const end = normToCanvas(annotation.nEndX, annotation.nEndY, layout);
            startX = start.x;
            startY = start.y;
            endX = end.x;
            endY = end.y;
          } else {
            // Fallback to legacy coordinate scaling
            const scaleX = (layout.vW * layout.scale) / (video.videoWidth || 1);
            const scaleY = (layout.vH * layout.scale) / (video.videoHeight || 1);
            startX = layout.dx + (annotation.startPoint.x * scaleX);
            startY = layout.dy + (annotation.startPoint.y * scaleY);
            endX = layout.dx + (annotation.endPoint.x * scaleX);
            endY = layout.dy + (annotation.endPoint.y * scaleY);
          }
          
          // Draw arrow line
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(endX, endY);
          ctx.stroke();
          
          // Draw arrowhead (filled triangle) at the tip
          const angle = Math.atan2(endY - startY, endX - startX);
          const headLength = 15; // Fixed size for arrowhead
          
          ctx.fillStyle = annotation.color || '#EF4444';
          ctx.beginPath();
          ctx.moveTo(endX, endY);
          ctx.lineTo(
            endX - headLength * Math.cos(angle - Math.PI / 8),
            endY - headLength * Math.sin(angle - Math.PI / 8)
          );
          ctx.lineTo(
            endX - headLength * Math.cos(angle + Math.PI / 8),
            endY - headLength * Math.sin(angle + Math.PI / 8)
          );
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          
          // For numbered arrows, draw the numbered circle at the start
          if (annotation.type === 'numbered-arrow' && annotation.number) {
            console.log('🎯 VideoAnnotationCanvas: Drawing numbered arrow', annotation.number, 'at', startX, startY);
            const circleRadius = (annotation.size || 3) * 6;
            
            // Draw circle background
            ctx.beginPath();
            ctx.arc(startX, startY, circleRadius, 0, 2 * Math.PI);
            ctx.fillStyle = '#FFD700'; // Gold background
            ctx.fill();
            ctx.strokeStyle = annotation.color || '#EF4444';
            ctx.lineWidth = 2;
            ctx.stroke();
            
            // Draw number text
            ctx.fillStyle = '#000000'; // Black text
            ctx.font = `bold ${(annotation.size || 3) * 4}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(annotation.number.toString(), startX, startY);
            
            // Reset context state
            ctx.strokeStyle = annotation.color || '#EF4444';
            ctx.fillStyle = annotation.color || '#EF4444';
            ctx.lineWidth = annotation.size || 3;
            ctx.textAlign = 'start';
            ctx.textBaseline = 'alphabetic';
          }
        }
        // Text with normalized coordinates (preferred)
        else if (annotation.type === 'text' && annotation.text) {
          let x, y, fontSize;
          
          // Check if we have normalized coordinates
          if (annotation.nStartX != null && annotation.nStartY != null) {
            const pos = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
            x = pos.x;
            y = pos.y;
            // Scale font size based on video scaling
            fontSize = (annotation.fontSize || 16) * layout.scale;
          } else if (annotation.startPoint) {
            // Fallback to legacy coordinate scaling
            const scaleX = (layout.vW * layout.scale) / (video.videoWidth || 1);
            const scaleY = (layout.vH * layout.scale) / (video.videoHeight || 1);
            x = layout.dx + (annotation.startPoint.x * scaleX);
            y = layout.dy + (annotation.startPoint.y * scaleY);
            fontSize = annotation.fontSize || 16;
          }
          
          if (x != null && y != null) {
            ctx.font = `${fontSize}px Arial`;
            ctx.fillText(annotation.text, x, y);
          }
        }
        // Fallback to legacy pixel coordinates for backward compatibility
        else if (annotation.type === 'circle' && annotation.center && annotation.radius) {
          ctx.beginPath();
          ctx.arc(annotation.center.x, annotation.center.y, annotation.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      });
    } catch (error) {
      console.warn('Error drawing annotations:', error);
    }
  }, [videoRef, annotations]);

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

  // Re-draw when annotations change
  useEffect(() => {
    draw();
  }, [annotations, draw]);

  // Clear canvas when annotations array is emptied
  useEffect(() => {
    if (annotations.length === 0) {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          console.log('VideoAnnotationCanvas: Canvas cleared due to empty annotations');
        }
      }
    }
  }, [annotations.length]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 pointer-events-none ${className}`}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        pointerEvents: 'none'
      }}
    />
  );
}