import { useRef, useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { PenTool, ArrowRight, Circle, Square, Move, RotateCcw, Snowflake, Unlock } from 'lucide-react';

// Video layout information for coordinate transformations
interface VideoLayout {
  // CSS pixel rect of the video element on screen
  elX: number; elY: number; elW: number; elH: number;
  // Intrinsic video size (from video.videoWidth/Height)
  vW: number; vH: number;
  // How the intrinsic video is fitted into the element (contain)
  scale: number;      // CSS pixels per intrinsic pixel
  dx: number;         // left letterbox offset inside element (CSS px)
  dy: number;         // top letterbox offset inside element (CSS px)
}

// Get how the intrinsic video is drawn into the <video> element
function getContainLayout(videoEl: HTMLVideoElement): VideoLayout {
  const rect = videoEl.getBoundingClientRect();
  const vW = videoEl.videoWidth || 1;
  const vH = videoEl.videoHeight || 1;
  const elW = rect.width;
  const elH = rect.height;

  // scale for 'contain'
  const scale = Math.min(elW / vW, elH / vH);
  // centering offsets
  const drawW = vW * scale;
  const drawH = vH * scale;
  const dx = (elW - drawW) / 2;
  const dy = (elH - drawH) / 2;

  return { elX: rect.left, elY: rect.top, elW, elH, vW, vH, scale, dx, dy };
}

// Convert a mouse/touch client point to intrinsic video coords
function clientToVideoXY(clientX: number, clientY: number, layout: VideoLayout) {
  const xInEl = clientX - layout.elX;
  const yInEl = clientY - layout.elY;
  // subtract letterboxing
  const xInDraw = (xInEl - layout.dx) / layout.scale;
  const yInDraw = (yInEl - layout.dy) / layout.scale;
  return { vx: xInDraw, vy: yInDraw }; // intrinsic-space pixels
}

// Normalize intrinsic → [0,1]
function videoToNorm(vx: number, vy: number, layout: VideoLayout) {
  return { nx: vx / layout.vW, ny: vy / layout.vH };
}

// Norm → local canvas (CSS pixels), honoring letterboxing and scale
function normToCanvas(nx: number, ny: number, layout: VideoLayout) {
  const x = layout.dx + nx * layout.vW * layout.scale;
  const y = layout.dy + ny * layout.vH * layout.scale;
  return { x, y };
}

// Normalized radius (nr relative to videoWidth) to canvas pixels
function normRadiusToCanvas(nr: number, layout: VideoLayout) {
  return nr * layout.vW * layout.scale;
}

export interface AnnotationData {
  type: 'pen' | 'highlighter' | 'arrow' | 'numbered-arrow' | 'circle' | 'square' | 'text' | 'clear' | 'move' | 'freeze' | 'unfreeze';
  
  // Legacy pixel coordinates (for backward compatibility)
  points?: { x: number; y: number }[];
  startPoint?: { x: number; y: number };
  endPoint?: { x: number; y: number };
  center?: { x: number; y: number };
  radius?: number;
  width?: number;
  height?: number;
  
  // Normalized coordinates (preferred for new annotations)
  nx?: number;           // center.x / videoWidth (0-1)
  ny?: number;           // center.y / videoHeight (0-1)  
  nr?: number;           // radius / videoWidth (0-1)
  nStartX?: number;      // startPoint normalized
  nStartY?: number;
  nEndX?: number;        // endPoint normalized
  nEndY?: number;
  nWidth?: number;       // width normalized to videoWidth
  nHeight?: number;      // height normalized to videoHeight
  nPoints?: { nx: number; ny: number }[];  // normalized path points
  
  // Common properties
  color: string;
  size: number;
  text?: string;
  fontSize?: number;
  id?: string;
  number?: number; // For numbered arrows
  
  // Optional video dimensions for context
  vW?: number;           // source videoWidth when drawn
  vH?: number;           // source videoHeight when drawn
}

interface AnnotationCanvasProps {
  width: number;
  height: number;
  isAdmin: boolean;
  onAnnotation?: (data: AnnotationData) => void;
  className?: string;
  toolsOnly?: boolean;
  // Props for shared state between tools panel and drawing canvas
  currentTool?: 'pen' | 'highlighter' | 'arrow' | 'numbered-arrow' | 'circle' | 'square' | 'text' | 'move';
  onToolChange?: (tool: 'pen' | 'highlighter' | 'arrow' | 'numbered-arrow' | 'circle' | 'square' | 'text' | 'move') => void;
  currentColor?: string;
  onColorChange?: (color: string) => void;
  brushSize?: number;
  onBrushSizeChange?: (size: number) => void;
  onClearCanvas?: () => void;
  isFrozen?: boolean;
  // Video reference for coordinate transformations
  videoRef?: React.RefObject<HTMLVideoElement>;
  // External annotations to render
  annotations?: AnnotationData[];
  
  // Agent microphone controls
  isAgentMicMuted?: boolean;
  onToggleAgentMic?: () => void;
}

export function AnnotationCanvas({ 
  width, 
  height, 
  isAdmin, 
  onAnnotation,
  className,
  toolsOnly = false,
  // Shared state props
  currentTool: propCurrentTool,
  onToolChange,
  currentColor: propCurrentColor,
  onColorChange,
  brushSize: propBrushSize,
  onBrushSizeChange,
  onClearCanvas,
  isFrozen: propIsFrozen,
  videoRef,
  annotations: externalAnnotations = [],
  
  // Agent microphone controls
  isAgentMicMuted,
  onToggleAgentMic
}: AnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  
  // Use props for shared state if provided, otherwise local state
  const [localCurrentTool, setLocalCurrentTool] = useState<'pen' | 'highlighter' | 'arrow' | 'numbered-arrow' | 'circle' | 'square' | 'text' | 'move'>('pen');
  const [numberedArrowCounter, setNumberedArrowCounter] = useState(1);
  const [localCurrentColor, setLocalCurrentColor] = useState('#EF4444');
  const [localBrushSize, setLocalBrushSize] = useState(3);
  
  const currentTool = propCurrentTool || localCurrentTool;
  const currentColor = propCurrentColor || localCurrentColor;
  const brushSize = propBrushSize || localBrushSize;
  
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>([]);
  const [startPoint, setStartPoint] = useState<{ x: number; y: number } | null>(null);
  const [storedAnnotations, setStoredAnnotations] = useState<AnnotationData[]>([]);
  const [selectedAnnotation, setSelectedAnnotation] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [localIsFrozen, setLocalIsFrozen] = useState(false);
  
  const isFrozen = propIsFrozen !== undefined ? propIsFrozen : localIsFrozen;

  const setCurrentTool = onToolChange || setLocalCurrentTool;
  const setCurrentColor = onColorChange || setLocalCurrentColor;
  const setBrushSize = onBrushSizeChange || setLocalBrushSize;

  // Generate unique ID for annotations
  const generateId = () => `annotation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Enhanced hit testing that supports normalized coordinates
  const isPointInAnnotation = useCallback((clientX: number, clientY: number, annotation: AnnotationData): boolean => {
    const hitTolerance = 15; // Increased for better mobile touch support
    
    if (!videoRef?.current || !canvasRef.current) {
      // Fallback to legacy pixel-based hit testing if no video reference
      if (annotation.type === 'circle' && annotation.center && annotation.radius) {
        const distance = Math.sqrt(Math.pow(clientX - annotation.center.x, 2) + Math.pow(clientY - annotation.center.y, 2));
        return distance <= annotation.radius + hitTolerance;
      }
      return false;
    }

    const layout = getContainLayout(videoRef.current);
    // Use canvas rect instead of video rect for proper coordinate mapping
    const canvasRect = canvasRef.current.getBoundingClientRect();
    const px = clientX - canvasRect.left;
    const py = clientY - canvasRect.top;
    
    // Circle with normalized coordinates
    if (annotation.type === 'circle' && annotation.nx != null && annotation.ny != null && annotation.nr != null) {
      const { x: cx, y: cy } = normToCanvas(annotation.nx, annotation.ny, layout);
      const r = normRadiusToCanvas(annotation.nr, layout);
      const dx = px - cx;
      const dy = py - cy;
      const dist = Math.hypot(dx, dy);
      const hit = dist <= r + hitTolerance;
      
      console.log('🎯 HIT TEST CIRCLE:', {
        clickPx: px, clickPy: py,
        centerCx: cx, centerCy: cy,
        radius: r, distance: dist,
        threshold: r + hitTolerance,
        hit: hit,
        annotation: annotation.id
      });
      
      return hit;
    }
    
    // Arrow (regular and numbered) with normalized coordinates
    if ((annotation.type === 'arrow' || annotation.type === 'numbered-arrow') && 
        annotation.nStartX != null && annotation.nStartY != null && 
        annotation.nEndX != null && annotation.nEndY != null) {
      const start = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
      const end = normToCanvas(annotation.nEndX, annotation.nEndY, layout);
      
      // Distance from point to line segment
      const A = px - start.x;
      const B = py - start.y;
      const C = end.x - start.x;
      const D = end.y - start.y;
      
      const dot = A * C + B * D;
      const lenSq = C * C + D * D;
      
      if (lenSq === 0) return Math.hypot(A, B) <= hitTolerance;
      
      let param = dot / lenSq;
      param = Math.max(0, Math.min(1, param));
      
      const xx = start.x + param * C;
      const yy = start.y + param * D;
      
      return Math.hypot(px - xx, py - yy) <= hitTolerance;
    }
    
    // Square with normalized coordinates
    if (annotation.type === 'square' && 
        annotation.nStartX != null && annotation.nStartY != null && 
        annotation.nWidth != null && annotation.nHeight != null) {
      const { x, y } = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
      const width = annotation.nWidth * layout.vW * layout.scale;
      const height = annotation.nHeight * layout.vH * layout.scale;
      
      const hit = px >= x - hitTolerance && px <= x + width + hitTolerance &&
                  py >= y - hitTolerance && py <= y + height + hitTolerance;
      
      console.log('🎯 HIT TEST SQUARE:', {
        clickPx: px, clickPy: py,
        squareX: x, squareY: y,
        width: width, height: height,
        hitTolerance: hitTolerance,
        bounds: { left: x - hitTolerance, right: x + width + hitTolerance, top: y - hitTolerance, bottom: y + height + hitTolerance },
        hit: hit,
        annotation: annotation.id,
        normalizedCoords: { nStartX: annotation.nStartX, nStartY: annotation.nStartY, nWidth: annotation.nWidth, nHeight: annotation.nHeight }
      });
      
      return hit;
    }
    
    // Pen/highlighter strokes with normalized coordinates
    if ((annotation.type === 'pen' || annotation.type === 'highlighter') && annotation.points) {
      for (let i = 0; i < annotation.points.length; i++) {
        const point = annotation.points[i];
        let pointX, pointY;
        
        // Check if point has normalized coordinates
        if ((point as any).nx != null && (point as any).ny != null) {
          const canvasPoint = normToCanvas((point as any).nx, (point as any).ny, layout);
          pointX = canvasPoint.x;
          pointY = canvasPoint.y;
        } else {
          // Fallback to legacy coordinates
          pointX = point.x;
          pointY = point.y;
        }
        
        const dx = px - pointX;
        const dy = py - pointY;
        if (Math.hypot(dx, dy) <= hitTolerance) {
          return true;
        }
      }
      return false;
    }
    
    // Text with normalized coordinates
    if (annotation.type === 'text' && annotation.nStartX != null && annotation.nStartY != null) {
      const { x, y } = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
      const fontSize = (annotation.fontSize || 16) * layout.scale;
      const textWidth = (annotation.text?.length || 0) * fontSize * 0.6;
      
      return px >= x - hitTolerance && px <= x + textWidth + hitTolerance &&
             py >= y - fontSize - hitTolerance && py <= y + hitTolerance;
    }
    
    // Fallback to legacy coordinates for backward compatibility
    if (annotation.type === 'circle' && annotation.center && annotation.radius) {
      const distance = Math.sqrt(Math.pow(px - annotation.center.x, 2) + Math.pow(py - annotation.center.y, 2));
      return distance <= annotation.radius + hitTolerance;
    }
    
    if ((annotation.type === 'arrow' || annotation.type === 'numbered-arrow') && annotation.startPoint && annotation.endPoint) {
      // Legacy arrow hit detection
      const A = px - annotation.startPoint.x;
      const B = py - annotation.startPoint.y;
      const C = annotation.endPoint.x - annotation.startPoint.x;
      const D = annotation.endPoint.y - annotation.startPoint.y;
      
      const dot = A * C + B * D;
      const lenSq = C * C + D * D;
      
      if (lenSq === 0) return Math.hypot(A, B) <= hitTolerance;
      
      let param = dot / lenSq;
      param = Math.max(0, Math.min(1, param));
      
      const xx = annotation.startPoint.x + param * C;
      const yy = annotation.startPoint.y + param * D;
      
      return Math.hypot(px - xx, py - yy) <= hitTolerance;
    }
    
    if (annotation.type === 'square' && annotation.startPoint && annotation.width && annotation.height) {
      return px >= annotation.startPoint.x - hitTolerance && 
             px <= annotation.startPoint.x + annotation.width + hitTolerance &&
             py >= annotation.startPoint.y - hitTolerance && 
             py <= annotation.startPoint.y + annotation.height + hitTolerance;
    }
    
    if ((annotation.type === 'pen' || annotation.type === 'highlighter') && annotation.points) {
      for (const point of annotation.points) {
        const dx = px - point.x;
        const dy = py - point.y;
        if (Math.hypot(dx, dy) <= hitTolerance) {
          return true;
        }
      }
    }
    
    return false;
  }, [videoRef]);

  // Find annotation at point (for move tool)
  const findAnnotationAtPoint = useCallback((canvasX: number, canvasY: number): string | null => {
    // Convert canvas coordinates to client coordinates for hit testing
    const canvas = canvasRef.current;
    if (!canvas) return null;
    
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / canvas.width;
    const scaleY = rect.height / canvas.height;
    
    const clientX = rect.left + (canvasX * scaleX);
    const clientY = rect.top + (canvasY * scaleY);
    
    console.log('🎯 MOVE TOOL: Checking hit at canvas:', canvasX, canvasY, 'client:', clientX, clientY);
    
    // Check from top to bottom (last drawn first)
    for (let i = storedAnnotations.length - 1; i >= 0; i--) {
      const annotation = storedAnnotations[i];
      if (annotation.id && isPointInAnnotation(clientX, clientY, annotation)) {
        console.log('🎯 MOVE TOOL: Hit annotation:', annotation.type, annotation.id);
        return annotation.id;
      }
    }
    return null;
  }, [storedAnnotations, isPointInAnnotation]);

  // Move annotation by offset and update both pixel and normalized coordinates
  const moveAnnotation = useCallback((annotationId: string, offsetX: number, offsetY: number) => {
    setStoredAnnotations(prev => prev.map(annotation => {
      if (annotation.id === annotationId) {
        const moved = { ...annotation };
        
        // Update pixel coordinates
        if (moved.center) {
          moved.center = { x: moved.center.x + offsetX, y: moved.center.y + offsetY };
        }
        if (moved.startPoint) {
          moved.startPoint = { x: moved.startPoint.x + offsetX, y: moved.startPoint.y + offsetY };
        }
        if (moved.endPoint) {
          moved.endPoint = { x: moved.endPoint.x + offsetX, y: moved.endPoint.y + offsetY };
        }
        if (moved.points) {
          moved.points = moved.points.map(point => {
            const newPoint = { x: point.x + offsetX, y: point.y + offsetY };
            // Preserve normalized coordinates if they exist
            if ((point as any).nx != null && (point as any).ny != null) {
              return { ...newPoint, nx: (point as any).nx, ny: (point as any).ny };
            }
            return newPoint;
          });
        }
        
        // Update normalized coordinates to maintain accuracy for future moves
        if (videoRef?.current && canvasRef.current) {
          const layout = getContainLayout(videoRef.current);
          const canvasRect = canvasRef.current.getBoundingClientRect();
          
          // Update normalized circle coordinates
          if (moved.nx != null && moved.ny != null && moved.center) {
            const clientX = moved.center.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
            const clientY = moved.center.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
            const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
            const { nx, ny } = videoToNorm(vx, vy, layout);
            moved.nx = nx;
            moved.ny = ny;
          }
          
          // Update normalized start/end coordinates
          if (moved.nStartX != null && moved.startPoint) {
            const startClientX = moved.startPoint.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
            const startClientY = moved.startPoint.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
            const { vx: startVx, vy: startVy } = clientToVideoXY(startClientX, startClientY, layout);
            const { nx: startNx, ny: startNy } = videoToNorm(startVx, startVy, layout);
            moved.nStartX = startNx;
            moved.nStartY = startNy;
          }
          
          if (moved.nEndX != null && moved.endPoint) {
            const endClientX = moved.endPoint.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
            const endClientY = moved.endPoint.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
            const { vx: endVx, vy: endVy } = clientToVideoXY(endClientX, endClientY, layout);
            const { nx: endNx, ny: endNy } = videoToNorm(endVx, endVy, layout);
            moved.nEndX = endNx;
            moved.nEndY = endNy;
          }
          
          // Update normalized points for pen/highlighter strokes
          if (moved.points && moved.points.length > 0) {
            moved.points = moved.points.map(point => {
              if ((point as any).nx != null && (point as any).ny != null) {
                const clientX = point.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
                const clientY = point.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
                const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
                const { nx, ny } = videoToNorm(vx, vy, layout);
                return { ...point, nx, ny };
              }
              return point;
            });
          }
        }
        
        console.log('🎯 MOVE: Updated local annotation:', moved.id, moved);
        return moved;
      }
      return annotation;
    }));
  }, [videoRef]);

  const colors = [
    { name: 'Red', value: '#EF4444' },
    { name: 'Blue', value: '#2563EB' },
    { name: 'Green', value: '#10B981' },
    { name: 'Yellow', value: '#F59E0B' },
    { name: 'Black', value: '#000000' },
  ];

  // Helper function to draw arrow preview
  const drawArrowPreview = useCallback((ctx: CanvasRenderingContext2D, start: { x: number; y: number }, end: { x: number; y: number }) => {
    // Draw line
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    // Draw pointed arrowhead (filled triangle)
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const arrowLength = brushSize * 5;
    
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - arrowLength * Math.cos(angle - Math.PI / 8),
      end.y - arrowLength * Math.sin(angle - Math.PI / 8)
    );
    ctx.lineTo(
      end.x - arrowLength * Math.cos(angle + Math.PI / 8),
      end.y - arrowLength * Math.sin(angle + Math.PI / 8)
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }, [brushSize]);

  const drawNumberedArrowPreview = useCallback((ctx: CanvasRenderingContext2D, start: { x: number; y: number }, end: { x: number; y: number }, number: number, color?: string) => {
    const arrowColor = color || currentColor || '#EF4444';
    const lineWidth = ctx.lineWidth || brushSize || 3;
    
    // Save current context state
    const originalStrokeStyle = ctx.strokeStyle;
    const originalFillStyle = ctx.fillStyle;
    const originalLineWidth = ctx.lineWidth;
    const originalFont = ctx.font;
    const originalTextAlign = ctx.textAlign;
    const originalTextBaseline = ctx.textBaseline;
    
    // Draw line
    ctx.strokeStyle = arrowColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    // Draw pointed arrowhead (filled triangle) at the tip
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const arrowLength = lineWidth * 5;
    
    ctx.fillStyle = arrowColor;
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - arrowLength * Math.cos(angle - Math.PI / 8),
      end.y - arrowLength * Math.sin(angle - Math.PI / 8)
    );
    ctx.lineTo(
      end.x - arrowLength * Math.cos(angle + Math.PI / 8),
      end.y - arrowLength * Math.sin(angle + Math.PI / 8)
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Draw numbered circle at the start of the arrow (not the tip)
    const circleRadius = lineWidth * 6;
    ctx.beginPath();
    ctx.arc(start.x, start.y, circleRadius, 0, 2 * Math.PI);
    ctx.fillStyle = '#FFD700'; // Gold background
    ctx.fill();
    ctx.strokeStyle = arrowColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw the number in the circle at the start
    ctx.fillStyle = '#000000'; // Black text
    ctx.font = `bold ${lineWidth * 4}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number.toString(), start.x, start.y);
    
    // Restore context state
    ctx.strokeStyle = originalStrokeStyle;
    ctx.fillStyle = originalFillStyle;
    ctx.lineWidth = originalLineWidth;
    ctx.font = originalFont;
    ctx.textAlign = originalTextAlign;
    ctx.textBaseline = originalTextBaseline;
  }, [brushSize, currentColor]);

  // Clear canvas function
  const clearCanvas = useCallback(() => {
    console.log('AnnotationCanvas: clearCanvas called');
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        console.log('AnnotationCanvas: Canvas context cleared');
      }
    }
    setStoredAnnotations([]);
    console.log('AnnotationCanvas: Stored annotations cleared');
    onAnnotation?.({ type: 'clear', color: '', size: 0 });
    onClearCanvas?.();
  }, [onAnnotation, onClearCanvas]);

  // Handle clear commands and clear-annotations messages
  useEffect(() => {
    const handleIncomingAnnotation = (data: any) => {
      if (data.type === 'clear') {
        console.log('Agent annotation canvas: Handling clear command');
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            console.log('Agent annotation canvas: Canvas cleared');
          }
        }
        setStoredAnnotations([]);
        console.log('Agent annotation canvas: Stored annotations cleared');
      }
    };

    // Store the handler globally so it can be called by the agent
    if (isAdmin) {
      (window as any).handleAgentAnnotation = handleIncomingAnnotation;
      console.log('Agent annotation canvas: Clear handler registered for admin');
    }
    
    return () => {
      if (isAdmin) {
        (window as any).handleAgentAnnotation = undefined;
      }
    };
  }, [isAdmin]);

  // Listen for clear-annotations socket message to clear stored annotations
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const handleClearAnnotations = () => {
        console.log('Annotation canvas: clearAnnotations called, isAdmin:', isAdmin);
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            console.log('Annotation canvas: Canvas DOM cleared');
          }
        }
        setStoredAnnotations([]);
        console.log('Annotation canvas: storedAnnotations state cleared');
      };

      // Store handler globally for socket to call
      if (isAdmin) {
        (window as any).clearAgentAnnotationCanvas = handleClearAnnotations;
        console.log('Agent annotation canvas: clearAgentAnnotationCanvas handler registered for admin');
      } else {
        (window as any).clearAnnotations = handleClearAnnotations;
        console.log('User annotation canvas: clearAnnotations handler registered for user');
      }
      
      return () => {
        if (isAdmin) {
          (window as any).clearAgentAnnotationCanvas = undefined;
        } else {
          (window as any).clearAnnotations = undefined;
        }
      };
    }
  }, [isAdmin, storedAnnotations.length]);

  // Handle clearing canvas when clear annotation is received
  useEffect(() => {
    const handleClear = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
      setStoredAnnotations([]);
    };

    // Listen for clear events from socket (for users receiving annotations)
    if (!toolsOnly && !isAdmin) {
      // This is the user's read-only canvas - it should clear when agent clears
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.addEventListener('clear', handleClear);
        return () => canvas.removeEventListener('clear', handleClear);
      }
    }
  }, [toolsOnly, isAdmin]);

  // Enhanced function to redraw annotations with coordinate transformation support
  const redrawStoredAnnotations = useCallback((ctx: CanvasRenderingContext2D) => {
    // Combine stored annotations with external annotations 
    const allAnnotations = [...storedAnnotations, ...externalAnnotations];
    
    console.log('🎯 REDRAWING ANNOTATIONS:', allAnnotations.map(a => ({ type: a.type, number: a.number })));
    
    allAnnotations.forEach(annotation => {
      ctx.strokeStyle = annotation.color;
      ctx.fillStyle = annotation.color;
      ctx.lineWidth = annotation.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Handle normalized coordinates if video reference is available
      if (videoRef?.current) {
        const layout = getContainLayout(videoRef.current);
        
        // Circle with normalized coordinates (preferred)
        if (annotation.type === 'circle' && annotation.nx != null && annotation.ny != null && annotation.nr != null) {
          const { x, y } = normToCanvas(annotation.nx, annotation.ny, layout);
          const r = normRadiusToCanvas(annotation.nr, layout);
          
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.stroke();
          return;
        }
        
        // Arrow with normalized coordinates (preferred)
        if ((annotation.type === 'arrow' || annotation.type === 'numbered-arrow') && 
            annotation.nStartX != null && annotation.nStartY != null && 
            annotation.nEndX != null && annotation.nEndY != null) {
          const startPos = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
          const endPos = normToCanvas(annotation.nEndX, annotation.nEndY, layout);
          
          if (annotation.type === 'numbered-arrow' && annotation.number) {
            console.log('🎯 RENDERING NUMBERED ARROW:', annotation.number, startPos, endPos);
            drawNumberedArrowPreview(ctx, startPos, endPos, annotation.number, annotation.color);
          } else {
            drawArrowPreview(ctx, startPos, endPos);
          }
          return;
        }
        
        // Square with normalized coordinates (preferred)
        if (annotation.type === 'square' && 
            annotation.nStartX != null && annotation.nStartY != null && 
            annotation.nWidth != null && annotation.nHeight != null) {
          const startPos = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
          const width = annotation.nWidth * layout.vW * layout.scale;
          const height = annotation.nHeight * layout.vH * layout.scale;
          
          ctx.beginPath();
          ctx.rect(startPos.x, startPos.y, width, height);
          ctx.stroke();
          return;
        }
        
        // Text with normalized coordinates (preferred) 
        if (annotation.type === 'text' && 
            annotation.nStartX != null && annotation.nStartY != null && 
            annotation.text && annotation.fontSize) {
          const textPos = normToCanvas(annotation.nStartX, annotation.nStartY, layout);
          
          ctx.font = `${annotation.fontSize}px Arial`;
          ctx.fillText(annotation.text, textPos.x, textPos.y);
          return;
        }
      }
      
      // Fallback to legacy pixel coordinates for backward compatibility
      if (annotation.type === 'pen' || annotation.type === 'highlighter') {
        if (annotation.points && annotation.points.length > 1) {
          // Check if this is actually a pen tool that was stored as highlighter for consistency
          const isPenTool = annotation.color && !annotation.color.includes('80');
          ctx.strokeStyle = annotation.type === 'highlighter' && !isPenTool ? annotation.color + '80' : annotation.color;
          ctx.beginPath();
          ctx.moveTo(annotation.points[0].x, annotation.points[0].y);
          for (let i = 1; i < annotation.points.length; i++) {
            ctx.lineTo(annotation.points[i].x, annotation.points[i].y);
          }
          ctx.stroke();
        }
      } else if (annotation.type === 'circle' && annotation.center && annotation.radius) {
        ctx.beginPath();
        ctx.arc(annotation.center.x, annotation.center.y, annotation.radius, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (annotation.type === 'square' && annotation.startPoint && annotation.width && annotation.height) {
        ctx.beginPath();
        ctx.rect(annotation.startPoint.x, annotation.startPoint.y, annotation.width, annotation.height);
        ctx.stroke();
      } else if (annotation.type === 'arrow' && annotation.startPoint && annotation.endPoint) {
        drawArrowPreview(ctx, annotation.startPoint, annotation.endPoint);
      } else if (annotation.type === 'numbered-arrow' && annotation.startPoint && annotation.endPoint && annotation.number) {
        console.log('🎯 FALLBACK NUMBERED ARROW:', annotation.number, annotation.startPoint, annotation.endPoint);
        drawNumberedArrowPreview(ctx, annotation.startPoint, annotation.endPoint, annotation.number, annotation.color);
      } else if (annotation.type === 'text' && annotation.startPoint && annotation.text && annotation.fontSize) {
        ctx.font = `${annotation.fontSize}px Arial`;
        ctx.fillText(annotation.text, annotation.startPoint.x, annotation.startPoint.y);
      }
    });
  }, [storedAnnotations, externalAnnotations, videoRef, drawArrowPreview]);

  // Get canvas coordinates from mouse/touch event
  const getCanvasCoordinates = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, isOutside: false };

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    let clientX, clientY;

    if ('touches' in e) {
      const touch = e.touches[0] || e.changedTouches[0];
      clientX = touch.clientX;
      clientY = touch.clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    
    const isOutside = clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
    
    return { x, y, isOutside };
  }, []);

  // Start drawing
  const startDrawing = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isAdmin) return;
    
    e.preventDefault();
    
    const coordsResult = getCanvasCoordinates(e);
    const coords = { x: coordsResult.x, y: coordsResult.y };
    
    if (currentTool === 'move') {
      // Handle move tool
      const annotationId = findAnnotationAtPoint(coords.x, coords.y);
      if (annotationId) {
        setSelectedAnnotation(annotationId);
        setIsDragging(true);
        setDragOffset({ x: coords.x, y: coords.y });
        setIsDrawing(true);
      }
      return;
    }
    
    setIsDrawing(true);
    
    if (currentTool === 'pen' || currentTool === 'highlighter') {
      setCurrentPath([coords]);
    } else if (currentTool === 'arrow' || currentTool === 'numbered-arrow' || currentTool === 'circle' || currentTool === 'square') {
      setStartPoint(coords);
    } else if (currentTool === 'text') {
      // For text tool, immediately create annotation
      const text = prompt('Enter text:');
      if (text) {
        const annotationData: AnnotationData = {
          type: 'text',
          startPoint: coords,
          text,
          color: currentColor,
          size: brushSize,
          fontSize: brushSize * 4,
          id: generateId()
        };
        
        // Add normalized coordinates if video reference is available
        if (videoRef?.current) {
          const layout = getContainLayout(videoRef.current);
          const canvasRect = canvasRef.current?.getBoundingClientRect();
          
          if (canvasRect) {
            // Convert text position to normalized coordinates
            const clientX = coords.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
            const clientY = coords.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
            const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
            const { nx, ny } = videoToNorm(vx, vy, layout);
            
            // Add normalized coordinates
            annotationData.nStartX = nx;
            annotationData.nStartY = ny;
            annotationData.vW = layout.vW;
            annotationData.vH = layout.vH;
          }
        }
        
        onAnnotation?.(annotationData);
        setStoredAnnotations(prev => [...prev, annotationData]);
      }
      setIsDrawing(false);
    }
  }, [isAdmin, currentTool, currentColor, brushSize, onAnnotation, getCanvasCoordinates, findAnnotationAtPoint]);

  // Continue drawing
  const draw = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isAdmin) return;
    
    e.preventDefault();
    const coordsResult = getCanvasCoordinates(e);
    const coords = { x: coordsResult.x, y: coordsResult.y };
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    
    if (!ctx || !canvas) return;

    if (currentTool === 'move' && isDragging && selectedAnnotation) {
      // Handle moving annotation
      const offsetX = coords.x - dragOffset.x;
      const offsetY = coords.y - dragOffset.y;
      
      // Clear canvas and redraw with moved annotation
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Create temporary annotations with the selected one moved
      const tempAnnotations = storedAnnotations.map(annotation => {
        if (annotation.id === selectedAnnotation) {
          const moved = { ...annotation };
          
          if (moved.center) {
            moved.center = { x: moved.center.x + offsetX, y: moved.center.y + offsetY };
          }
          if (moved.startPoint) {
            moved.startPoint = { x: moved.startPoint.x + offsetX, y: moved.startPoint.y + offsetY };
          }
          if (moved.endPoint) {
            moved.endPoint = { x: moved.endPoint.x + offsetX, y: moved.endPoint.y + offsetY };
          }
          if (moved.points) {
            moved.points = moved.points.map(point => ({ x: point.x + offsetX, y: point.y + offsetY }));
          }
          
          return moved;
        }
        return annotation;
      });
      
      // Redraw with temporary positions
      tempAnnotations.forEach(annotation => {
        ctx.strokeStyle = annotation.color;
        ctx.fillStyle = annotation.color;
        ctx.lineWidth = annotation.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (annotation.type === 'pen' || annotation.type === 'highlighter') {
          if (annotation.points && annotation.points.length > 1) {
            const originalTool = (annotation as any).originalTool || annotation.type;
            ctx.strokeStyle = originalTool === 'highlighter' ? annotation.color + '80' : annotation.color;
            ctx.beginPath();
            ctx.moveTo(annotation.points[0].x, annotation.points[0].y);
            for (let i = 1; i < annotation.points.length; i++) {
              ctx.lineTo(annotation.points[i].x, annotation.points[i].y);
            }
            ctx.stroke();
          }
        } else if (annotation.type === 'circle' && annotation.center && annotation.radius) {
          ctx.beginPath();
          ctx.arc(annotation.center.x, annotation.center.y, annotation.radius, 0, 2 * Math.PI);
          ctx.stroke();
        } else if (annotation.type === 'square' && annotation.startPoint && annotation.width && annotation.height) {
          ctx.beginPath();
          ctx.rect(annotation.startPoint.x, annotation.startPoint.y, annotation.width, annotation.height);
          ctx.stroke();
        } else if (annotation.type === 'arrow' && annotation.startPoint && annotation.endPoint) {
          drawArrowPreview(ctx, annotation.startPoint, annotation.endPoint);
        } else if (annotation.type === 'numbered-arrow' && annotation.startPoint && annotation.endPoint && annotation.number) {
          drawNumberedArrowPreview(ctx, annotation.startPoint, annotation.endPoint, annotation.number, annotation.color);
        } else if (annotation.type === 'text' && annotation.startPoint && annotation.text && annotation.fontSize) {
          ctx.font = `${annotation.fontSize}px Arial`;
          ctx.fillText(annotation.text, annotation.startPoint.x, annotation.startPoint.y);
        }
      });
      
      return;
    }

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      setCurrentPath(prev => [...prev, coords]);
      
      // Draw on canvas in real-time
      if (currentPath.length > 0) {
        ctx.strokeStyle = currentTool === 'highlighter' ? currentColor + '80' : currentColor;
        ctx.lineWidth = brushSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        ctx.beginPath();
        ctx.moveTo(currentPath[currentPath.length - 1].x, currentPath[currentPath.length - 1].y);
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
      }
    } else if ((currentTool === 'circle' || currentTool === 'square' || currentTool === 'arrow' || currentTool === 'numbered-arrow') && startPoint) {
      // Clear canvas and redraw everything for shape preview
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Redraw all stored annotations first
      redrawStoredAnnotations(ctx);
      
      // Set up drawing style for preview
      ctx.strokeStyle = currentColor;
      ctx.fillStyle = currentColor;
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      
      if (currentTool === 'circle') {
        // Draw preview circle - simple approach
        const radius = Math.sqrt(
          Math.pow(coords.x - startPoint.x, 2) + Math.pow(coords.y - startPoint.y, 2)
        );
        ctx.beginPath();
        ctx.arc(startPoint.x, startPoint.y, radius, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (currentTool === 'square') {
        // Draw preview square/rectangle
        const width = coords.x - startPoint.x;
        const height = coords.y - startPoint.y;
        ctx.beginPath();
        ctx.rect(startPoint.x, startPoint.y, width, height);
        ctx.stroke();
      } else if (currentTool === 'arrow') {
        // Draw preview arrow
        drawArrowPreview(ctx, startPoint, coords);
      } else if (currentTool === 'numbered-arrow') {
        // Draw preview numbered arrow
        drawNumberedArrowPreview(ctx, startPoint, coords, numberedArrowCounter, currentColor);
      }
    }
  }, [isDrawing, isAdmin, currentTool, currentPath, currentColor, brushSize, startPoint, getCanvasCoordinates, redrawStoredAnnotations, drawArrowPreview, isDragging, selectedAnnotation, dragOffset, storedAnnotations, moveAnnotation]);

  // Stop drawing
  const stopDrawing = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isAdmin) return;
    
    e.preventDefault();
    setIsDrawing(false);
    
    const coordsResult = getCanvasCoordinates(e);
    const coords = { x: coordsResult.x, y: coordsResult.y };
    let annotationData: AnnotationData;

    if (currentTool === 'move' && isDragging && selectedAnnotation) {
      // Finalize the move
      const offsetX = coords.x - dragOffset.x;
      const offsetY = coords.y - dragOffset.y;
      
      moveAnnotation(selectedAnnotation, offsetX, offsetY);
      
      // Use a direct approach: get the original annotation and apply the same transformation
      const originalAnnotation = storedAnnotations.find(a => a.id === selectedAnnotation);
      if (originalAnnotation) {
        // Create the transformed annotation that matches what moveAnnotation produces
        const updatedAnnotation = { ...originalAnnotation };
        
        // Apply the exact same transformations as moveAnnotation
        if (updatedAnnotation.center) {
          updatedAnnotation.center = { x: updatedAnnotation.center.x + offsetX, y: updatedAnnotation.center.y + offsetY };
        }
        if (updatedAnnotation.startPoint) {
          updatedAnnotation.startPoint = { x: updatedAnnotation.startPoint.x + offsetX, y: updatedAnnotation.startPoint.y + offsetY };
        }
        if (updatedAnnotation.endPoint) {
          updatedAnnotation.endPoint = { x: updatedAnnotation.endPoint.x + offsetX, y: updatedAnnotation.endPoint.y + offsetY };
        }
        if (updatedAnnotation.points) {
          updatedAnnotation.points = updatedAnnotation.points.map(point => {
            const newPoint = { x: point.x + offsetX, y: point.y + offsetY };
            if ((point as any).nx != null && (point as any).ny != null) {
              return { ...newPoint, nx: (point as any).nx, ny: (point as any).ny };
            }
            return newPoint;
          });
        }
        
        // Apply the same normalized coordinate updates as moveAnnotation
        if (videoRef?.current && canvasRef.current) {
          const layout = getContainLayout(videoRef.current);
          const canvasRect = canvasRef.current.getBoundingClientRect();
          
          if (updatedAnnotation.nx != null && updatedAnnotation.ny != null && updatedAnnotation.center) {
            const clientX = updatedAnnotation.center.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
            const clientY = updatedAnnotation.center.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
            const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
            const { nx, ny } = videoToNorm(vx, vy, layout);
            updatedAnnotation.nx = nx;
            updatedAnnotation.ny = ny;
          }
          
          if (updatedAnnotation.nStartX != null && updatedAnnotation.startPoint) {
            const startClientX = updatedAnnotation.startPoint.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
            const startClientY = updatedAnnotation.startPoint.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
            const { vx: startVx, vy: startVy } = clientToVideoXY(startClientX, startClientY, layout);
            const { nx: startNx, ny: startNy } = videoToNorm(startVx, startVy, layout);
            updatedAnnotation.nStartX = startNx;
            updatedAnnotation.nStartY = startNy;
          }
          
          if (updatedAnnotation.nEndX != null && updatedAnnotation.endPoint) {
            const endClientX = updatedAnnotation.endPoint.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
            const endClientY = updatedAnnotation.endPoint.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
            const { vx: endVx, vy: endVy } = clientToVideoXY(endClientX, endClientY, layout);
            const { nx: endNx, ny: endNy } = videoToNorm(endVx, endVy, layout);
            updatedAnnotation.nEndX = endNx;
            updatedAnnotation.nEndY = endNy;
          }
          
          if (updatedAnnotation.points && updatedAnnotation.points.length > 0) {
            updatedAnnotation.points = updatedAnnotation.points.map(point => {
              if ((point as any).nx != null && (point as any).ny != null) {
                const clientX = point.x * (canvasRect.width / canvasRef.current.width) + canvasRect.left;
                const clientY = point.y * (canvasRect.height / canvasRef.current.height) + canvasRect.top;
                const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
                const { nx, ny } = videoToNorm(vx, vy, layout);
                return { ...point, nx, ny };
              }
              return point;
            });
          }
        }
        
        console.log('🎯 MOVE TOOL: Sending updated annotation:', updatedAnnotation);
        onAnnotation?.(updatedAnnotation);
      }
      
      setIsDragging(false);
      setSelectedAnnotation(null);
      setDragOffset({ x: 0, y: 0 });
      return;
    }

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      // Make pen work exactly like highlighter for coordinate consistency
      annotationData = {
        type: 'highlighter', // Both use highlighter type for coordinate handling
        points: [...currentPath, coords],
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
      
      // Add normalized coordinates if video reference is available
      if (videoRef?.current) {
        const layout = getContainLayout(videoRef.current);
        const canvasRect = canvasRef.current?.getBoundingClientRect();
        console.log(`🔍 ${currentTool.toUpperCase()} TOOL: Layout and canvas available for normalization`);
        
        if (canvasRect) {
          // Convert all points to normalized coordinates
          const normalizedPoints = [...currentPath, coords].map(point => {
            const clientX = point.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
            const clientY = point.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
            const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
            const { nx, ny } = videoToNorm(vx, vy, layout);
            return { x: point.x, y: point.y, nx, ny };
          });
          
          console.log(`🔍 ${currentTool.toUpperCase()} TOOL: Normalized points:`, normalizedPoints);
          annotationData.points = normalizedPoints;
          annotationData.vW = layout.vW;
          annotationData.vH = layout.vH;
        }
      }
    } else if (currentTool === 'arrow' && startPoint) {
      annotationData = {
        type: 'arrow',
        startPoint,
        endPoint: coords,
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
      
      // Add normalized coordinates if video reference is available
      if (videoRef?.current) {
        const layout = getContainLayout(videoRef.current);
        const canvasRect = canvasRef.current?.getBoundingClientRect();
        
        if (canvasRect) {
          // Convert start point to normalized coordinates
          const startClientX = startPoint.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
          const startClientY = startPoint.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
          const { vx: startVx, vy: startVy } = clientToVideoXY(startClientX, startClientY, layout);
          const { nx: startNx, ny: startNy } = videoToNorm(startVx, startVy, layout);
          
          // Convert end point to normalized coordinates
          const endClientX = coords.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
          const endClientY = coords.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
          const { vx: endVx, vy: endVy } = clientToVideoXY(endClientX, endClientY, layout);
          const { nx: endNx, ny: endNy } = videoToNorm(endVx, endVy, layout);
          
          // Add normalized coordinates
          annotationData.nStartX = startNx;
          annotationData.nStartY = startNy;
          annotationData.nEndX = endNx;
          annotationData.nEndY = endNy;
          annotationData.vW = layout.vW;
          annotationData.vH = layout.vH;
        }
      }
    } else if (currentTool === 'numbered-arrow' && startPoint) {
      annotationData = {
        type: 'numbered-arrow',
        startPoint,
        endPoint: coords,
        color: currentColor,
        size: brushSize,
        number: numberedArrowCounter,
        id: generateId()
      };
      
      // Add normalized coordinates if video reference is available
      if (videoRef?.current) {
        const layout = getContainLayout(videoRef.current);
        const canvasRect = canvasRef.current?.getBoundingClientRect();
        
        if (canvasRect) {
          // Convert start point to normalized coordinates
          const startClientX = startPoint.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
          const startClientY = startPoint.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
          const { vx: startVx, vy: startVy } = clientToVideoXY(startClientX, startClientY, layout);
          const { nx: startNx, ny: startNy } = videoToNorm(startVx, startVy, layout);
          
          // Convert end point to normalized coordinates
          const endClientX = coords.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
          const endClientY = coords.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
          const { vx: endVx, vy: endVy } = clientToVideoXY(endClientX, endClientY, layout);
          const { nx: endNx, ny: endNy } = videoToNorm(endVx, endVy, layout);
          
          // Add normalized coordinates
          annotationData.nStartX = startNx;
          annotationData.nStartY = startNy;
          annotationData.nEndX = endNx;
          annotationData.nEndY = endNy;
          annotationData.vW = layout.vW;
          annotationData.vH = layout.vH;
        }
      }
      
      // Increment the counter for the next numbered arrow
      setNumberedArrowCounter(prev => prev + 1);
    } else if (currentTool === 'circle' && startPoint) {
      const radius = Math.sqrt(
        Math.pow(coords.x - startPoint.x, 2) + Math.pow(coords.y - startPoint.y, 2)
      );
      
      // Create annotation with both normalized and legacy coordinates
      annotationData = {
        type: 'circle',
        // Legacy coordinates for backward compatibility
        center: startPoint,
        radius,
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
      
      // Add normalized coordinates if video reference is available
      if (videoRef?.current) {
        const layout = getContainLayout(videoRef.current);
        
        // Convert canvas coordinates to video coordinates
        const canvasRect = canvasRef.current?.getBoundingClientRect();
        if (canvasRect) {
          const clientX = startPoint.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
          const clientY = startPoint.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
          const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
          const { nx, ny } = videoToNorm(vx, vy, layout);
          const nr = (radius * (canvasRect.width / (canvasRef.current?.width || 1))) / layout.vW / layout.scale;
          
          // Add normalized coordinates
          annotationData.nx = nx;
          annotationData.ny = ny;
          annotationData.nr = nr;
          annotationData.vW = layout.vW;
          annotationData.vH = layout.vH;
        }
      }
    } else if (currentTool === 'square' && startPoint) {
      const width = Math.abs(coords.x - startPoint.x);
      const height = Math.abs(coords.y - startPoint.y);
      
      annotationData = {
        type: 'square',
        startPoint,
        width,
        height,
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
      
      // Add normalized coordinates if video reference is available
      if (videoRef?.current) {
        const layout = getContainLayout(videoRef.current);
        const canvasRect = canvasRef.current?.getBoundingClientRect();
        
        if (canvasRect) {
          // Convert start point to normalized coordinates
          const clientX = startPoint.x * (canvasRect.width / (canvasRef.current?.width || 1)) + canvasRect.left;
          const clientY = startPoint.y * (canvasRect.height / (canvasRef.current?.height || 1)) + canvasRect.top;
          const { vx, vy } = clientToVideoXY(clientX, clientY, layout);
          const { nx, ny } = videoToNorm(vx, vy, layout);
          
          // Convert dimensions to normalized size
          const nWidth = (width * (canvasRect.width / (canvasRef.current?.width || 1))) / layout.vW / layout.scale;
          const nHeight = (height * (canvasRect.height / (canvasRef.current?.height || 1))) / layout.vH / layout.scale;
          
          // Add normalized coordinates
          annotationData.nStartX = nx;
          annotationData.nStartY = ny;
          annotationData.nWidth = nWidth;
          annotationData.nHeight = nHeight;
          annotationData.vW = layout.vW;
          annotationData.vH = layout.vH;
        }
      }
    } else {
      return;
    }

    onAnnotation?.(annotationData);
    
    // Store the annotation locally for redrawing during previews
    setStoredAnnotations(prev => [...prev, annotationData]);
    
    setCurrentPath([]);
    setStartPoint(null);
  }, [isDrawing, isAdmin, currentTool, currentPath, currentColor, brushSize, startPoint, onAnnotation, getCanvasCoordinates, isDragging, selectedAnnotation, dragOffset, moveAnnotation, storedAnnotations, generateId]);

  // Custom numbered arrow icon component - matches your design
  const NumberedArrowIcon = () => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Arrow pointing right */}
      <path d="M12 10L8 6V8H4V12H8V14L12 10Z" fill="white"/>
      {/* White circle with number */}
      <circle cx="15" cy="6" r="3" fill="white"/>
      <text x="15" y="8.5" textAnchor="middle" fill="#1E40AF" fontSize="6" fontWeight="bold">
        {String(numberedArrowCounter).padStart(2, '0')}
      </text>
    </svg>
  );

  // Tools Panel Component
  const ToolsPanel = () => (
    <div className="space-y-4">
      <h4 className="font-medium text-gray-900">Annotation Tools</h4>
      
      {/* Drawing Tools */}
      <div>
        <p className="text-sm font-medium text-gray-700 mb-3">Drawing Tools</p>
        <div className="grid grid-cols-3 gap-4">
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => setCurrentTool('pen')}
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all",
                currentTool === 'pen' 
                  ? 'bg-blue-700 text-white shadow-lg' 
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              )}
              title="Pen"
            >
              <PenTool size={18} fill="currentColor" />
            </button>
            <span className="text-xs text-gray-600">Pen</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => setCurrentTool('arrow')}
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all",
                currentTool === 'arrow' 
                  ? 'bg-blue-700 text-white shadow-lg' 
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              )}
              title="Arrow"
            >
              <ArrowRight size={18} />
            </button>
            <span className="text-xs text-gray-600">Arrow</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => setCurrentTool('numbered-arrow')}
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all",
                currentTool === 'numbered-arrow' 
                  ? 'bg-blue-700 text-white shadow-lg' 
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              )}
              title="Numbered Arrow"
            >
              <NumberedArrowIcon />
            </button>
            <span className="text-xs text-gray-600 text-center">Numbered Arrow</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => setCurrentTool('circle')}
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all",
                currentTool === 'circle' 
                  ? 'bg-blue-700 text-white shadow-lg' 
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              )}
              title="Circle"
            >
              <Circle size={18} />
            </button>
            <span className="text-xs text-gray-600">Circle</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => setCurrentTool('square')}
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all",
                currentTool === 'square' 
                  ? 'bg-blue-700 text-white shadow-lg' 
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              )}
              title="Square"
            >
              <Square size={18} />
            </button>
            <span className="text-xs text-gray-600">Square</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => setCurrentTool('move')}
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all",
                currentTool === 'move' 
                  ? 'bg-blue-700 text-white shadow-lg' 
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              )}
              title="Move Tool"
            >
              <Move size={18} />
            </button>
            <span className="text-xs text-gray-600">Move</span>
          </div>

        </div>
      </div>

      <Separator />

      {/* Color Palette */}
      <div>
        <p className="text-sm font-medium text-gray-700 mb-2">Colors</p>
        <div className="flex space-x-2">
          {colors.map((color) => (
            <button
              key={color.value}
              onClick={() => setCurrentColor(color.value)}
              className={cn(
                'w-8 h-8 rounded-full border-2 transition-all',
                currentColor === color.value ? 'border-gray-800 scale-110' : 'border-gray-300'
              )}
              style={{ backgroundColor: color.value }}
              title={color.name}
            />
          ))}
        </div>
      </div>

      {/* Brush Size */}
      <div>
        <p className="text-sm font-medium text-gray-700 mb-2">
          {currentTool === 'text' ? 'Font Size' : 'Brush Size'}: {currentTool === 'text' ? brushSize * 4 : brushSize}px
        </p>
        <Slider
          value={[brushSize]}
          onValueChange={(value) => setBrushSize(value[0])}
          min={1}
          max={currentTool === 'text' ? 8 : 10}
          step={1}
          className="w-full"
        />
      </div>

      <Separator />

      {/* Actions */}
      <div className="space-y-3">
        <p className="text-sm font-medium text-gray-700">Actions</p>
        <div className="space-y-4">
          {/* First row: Clear and Freeze */}
          <div className="flex gap-4 justify-center">
            <div className="flex flex-col items-center gap-2">
              <button
                onClick={() => {
                  // Use the external clear handler if provided, otherwise use internal clear
                  if (onClearCanvas) {
                    onClearCanvas();
                  } else {
                    clearCanvas();
                  }
                }}
                className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-all shadow-lg"
                title="Clear All"
              >
                <RotateCcw size={18} />
              </button>
              <span className="text-xs text-gray-600">Clear Annotations</span>
            </div>
            
            <div className="flex flex-col items-center gap-2">
              <button
                onClick={() => {
                  const newFrozenState = !isFrozen;
                  if (propIsFrozen === undefined) {
                    setLocalIsFrozen(newFrozenState);
                  }
                  onAnnotation?.({ 
                    type: newFrozenState ? 'freeze' : 'unfreeze', 
                    color: '', 
                    size: 0 
                  });
                }}
                className={cn(
                  "w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-lg",
                  isFrozen 
                    ? 'bg-green-600 hover:bg-green-700 text-white' 
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                )}
                title={isFrozen ? 'Unfreeze Screen' : 'Freeze Screen'}
              >
                {isFrozen ? <Unlock size={18} /> : <Snowflake size={18} />}
              </button>
              <span className="text-xs text-gray-600">{isFrozen ? 'Unfreeze' : 'Freeze'}</span>
            </div>
          </div>
          
          {/* Second row: Agent Microphone Control - Only show if handler is provided */}
          {onToggleAgentMic && (
            <div className="flex justify-center">
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={onToggleAgentMic}
                  className={cn(
                    "w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-lg",
                    isAgentMicMuted 
                      ? 'bg-red-600 hover:bg-red-700 text-white' 
                      : 'bg-green-600 hover:bg-green-700 text-white'
                  )}
                  title={isAgentMicMuted ? 'Unmute Agent Mic' : 'Mute Agent Mic'}
                >
                  <i className={`fas ${isAgentMicMuted ? 'fa-microphone-slash' : 'fa-microphone'} text-lg`}></i>
                </button>
                <span className="text-xs text-gray-600">{isAgentMicMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // If toolsOnly is true, return just the tools panel
  if (toolsOnly) {
    return <ToolsPanel />;
  }

  if (!isAdmin) {
    // Read-only canvas for users
    return (
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className={cn('absolute top-0 left-0 pointer-events-none', className)}
        style={{ zIndex: 10 }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={cn(
        'absolute top-0 left-0 w-full h-full',
        className
      )}
      style={{
        cursor: currentTool === 'move' ? 'move' : 'crosshair',
        zIndex: 10
      }}
      onMouseDown={startDrawing}
      onMouseMove={draw}
      onMouseUp={stopDrawing}
      onMouseLeave={stopDrawing}
      onTouchStart={startDrawing}
      onTouchMove={draw}
      onTouchEnd={stopDrawing}
    />
  );
}