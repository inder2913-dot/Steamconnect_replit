import { useRef, useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

export interface AnnotationData {
  type: 'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text' | 'clear' | 'move' | 'freeze' | 'unfreeze' | 'smart-highlight' | 'zoom-area';
  points?: { x: number; y: number }[];
  color: string;
  size: number;
  startPoint?: { x: number; y: number };
  endPoint?: { x: number; y: number };
  center?: { x: number; y: number };
  radius?: number;
  width?: number;
  height?: number;
  text?: string;
  fontSize?: number;
  id?: string; // Add unique ID for moving annotations
}

interface AnnotationCanvasProps {
  width: number;
  height: number;
  isAdmin: boolean;
  onAnnotation?: (data: AnnotationData) => void;
  className?: string;
  toolsOnly?: boolean;
  // Props for shared state between tools panel and drawing canvas
  currentTool?: 'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text' | 'move' | 'smart-highlight' | 'zoom-area';
  onToolChange?: (tool: 'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text' | 'move' | 'smart-highlight' | 'zoom-area') => void;
  currentColor?: string;
  onColorChange?: (color: string) => void;
  brushSize?: number;
  onBrushSizeChange?: (size: number) => void;
  onClearCanvas?: () => void;
  isFrozen?: boolean;
  onDrawingStateChange?: (isDrawing: boolean) => void;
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
  onDrawingStateChange
}: AnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  
  // Use props for shared state if provided, otherwise local state
  const [localCurrentTool, setLocalCurrentTool] = useState<'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text' | 'move' | 'smart-highlight' | 'zoom-area'>('pen');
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

  // Notify parent component when drawing state changes
  useEffect(() => {
    if (onDrawingStateChange) {
      onDrawingStateChange(isDrawing);
    }
  }, [isDrawing, onDrawingStateChange]);
  const [localIsFrozen, setLocalIsFrozen] = useState(false);
  
  const isFrozen = propIsFrozen !== undefined ? propIsFrozen : localIsFrozen;

  const setCurrentTool = onToolChange || setLocalCurrentTool;
  const setCurrentColor = onColorChange || setLocalCurrentColor;
  const setBrushSize = onBrushSizeChange || setLocalBrushSize;

  // Generate unique ID for annotations
  const generateId = () => `annotation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Check if point is inside an annotation (for move tool)
  const isPointInAnnotation = useCallback((x: number, y: number, annotation: AnnotationData): boolean => {
    if (annotation.type === 'circle' && annotation.center && annotation.radius) {
      const distance = Math.sqrt(Math.pow(x - annotation.center.x, 2) + Math.pow(y - annotation.center.y, 2));
      return distance <= annotation.radius;
    } else if (annotation.type === 'square' && annotation.startPoint && annotation.width && annotation.height) {
      return x >= annotation.startPoint.x && 
             x <= annotation.startPoint.x + annotation.width &&
             y >= annotation.startPoint.y && 
             y <= annotation.startPoint.y + annotation.height;
    } else if (annotation.type === 'text' && annotation.startPoint) {
      // Simple bounding box for text (approximate)
      const textWidth = (annotation.text?.length || 0) * (annotation.fontSize || 16) * 0.6;
      const textHeight = annotation.fontSize || 16;
      return x >= annotation.startPoint.x && 
             x <= annotation.startPoint.x + textWidth &&
             y >= annotation.startPoint.y - textHeight && 
             y <= annotation.startPoint.y;
    } else if (annotation.type === 'arrow' && annotation.startPoint && annotation.endPoint) {
      // Check if point is near the arrow line (simplified)
      const lineLength = Math.sqrt(
        Math.pow(annotation.endPoint.x - annotation.startPoint.x, 2) + 
        Math.pow(annotation.endPoint.y - annotation.startPoint.y, 2)
      );
      const distanceToLine = Math.abs(
        (annotation.endPoint.y - annotation.startPoint.y) * x - 
        (annotation.endPoint.x - annotation.startPoint.x) * y + 
        annotation.endPoint.x * annotation.startPoint.y - 
        annotation.endPoint.y * annotation.startPoint.x
      ) / lineLength;
      return distanceToLine <= 10; // 10px tolerance
    } else if ((annotation.type === 'pen' || annotation.type === 'highlighter') && annotation.points) {
      // Check if point is near any part of the path
      return annotation.points.some(point => {
        const distance = Math.sqrt(Math.pow(x - point.x, 2) + Math.pow(y - point.y, 2));
        return distance <= 15; // 15px tolerance
      });
    }
    return false;
  }, []);

  // Find annotation at point (for move tool)
  const findAnnotationAtPoint = useCallback((x: number, y: number): string | null => {
    // Check from top to bottom (last drawn first)
    for (let i = storedAnnotations.length - 1; i >= 0; i--) {
      const annotation = storedAnnotations[i];
      if (annotation.id && isPointInAnnotation(x, y, annotation)) {
        return annotation.id;
      }
    }
    return null;
  }, [storedAnnotations, isPointInAnnotation]);

  // Move annotation by offset
  const moveAnnotation = useCallback((annotationId: string, offsetX: number, offsetY: number) => {
    setStoredAnnotations(prev => prev.map(annotation => {
      if (annotation.id === annotationId) {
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
    }));
  }, []);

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
    if (isAdmin && typeof window !== 'undefined') {
      const handleClearAnnotations = () => {
        console.log('Agent annotation canvas: clearAgentAnnotationCanvas called');
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            console.log('Agent annotation canvas: Canvas DOM cleared');
          }
        }
        setStoredAnnotations([]);
        console.log('Agent annotation canvas: storedAnnotations state cleared, length:', storedAnnotations.length);
      };

      // Store handler globally for socket to call
      (window as any).clearAgentAnnotationCanvas = handleClearAnnotations;
      console.log('Agent annotation canvas: clearAgentAnnotationCanvas handler registered for admin');
      
      return () => {
        (window as any).clearAgentAnnotationCanvas = undefined;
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

  // Function to redraw all stored annotations
  const redrawStoredAnnotations = useCallback((ctx: CanvasRenderingContext2D) => {
    storedAnnotations.forEach(annotation => {
      ctx.strokeStyle = annotation.color;
      ctx.fillStyle = annotation.color;
      ctx.lineWidth = annotation.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (annotation.type === 'pen' || annotation.type === 'highlighter') {
        if (annotation.points && annotation.points.length > 1) {
          ctx.strokeStyle = annotation.type === 'highlighter' ? annotation.color + '80' : annotation.color;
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
      } else if (annotation.type === 'text' && annotation.startPoint && annotation.text && annotation.fontSize) {
        ctx.font = `${annotation.fontSize}px Arial`;
        ctx.fillText(annotation.text, annotation.startPoint.x, annotation.startPoint.y);
      } else if (annotation.type === 'smart-highlight' && annotation.startPoint && annotation.width && annotation.height) {
        // Smart Highlight - glowing rectangle with enhanced visibility
        const { startPoint, width, height, color, size } = annotation;
        
        // Semi-transparent bright background
        ctx.fillStyle = color + '40';
        ctx.fillRect(startPoint.x, startPoint.y, width, height);
        
        // Glowing border effect
        ctx.strokeStyle = color;
        ctx.lineWidth = size * 2;
        ctx.shadowColor = color;
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.rect(startPoint.x, startPoint.y, width, height);
        ctx.stroke();
        
        // Reset shadow
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
      } else if (annotation.type === 'zoom-area' && annotation.startPoint && annotation.width && annotation.height) {
        // Zoom Area - dashed rectangle with magnifying glass effect
        const { startPoint, width, height, color, size } = annotation;
        
        // Dashed border
        ctx.strokeStyle = color;
        ctx.lineWidth = size;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.rect(startPoint.x, startPoint.y, width, height);
        ctx.stroke();
        ctx.setLineDash([]);
        
        // Add magnifying glass icon in corner
        const iconSize = 20;
        const iconX = startPoint.x + width - iconSize - 5;
        const iconY = startPoint.y + 5;
        ctx.beginPath();
        ctx.arc(iconX, iconY + 8, 8, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(iconX + 6, iconY + 14);
        ctx.lineTo(iconX + 10, iconY + 18);
        ctx.stroke();
      }
    });
  }, [storedAnnotations, drawArrowPreview]);

  // Global drawAnnotation function for receiving annotations from server
  const drawAnnotation = useCallback((data: AnnotationData) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Helper function to draw an arrow
    const drawArrow = (ctx: CanvasRenderingContext2D, start: { x: number; y: number }, end: { x: number; y: number }) => {
      const arrowLength = 15;
      const arrowAngle = Math.PI / 6;
      
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - arrowLength * Math.cos(angle - arrowAngle),
        end.y - arrowLength * Math.sin(angle - arrowAngle)
      );
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - arrowLength * Math.cos(angle + arrowAngle),
        end.y - arrowLength * Math.sin(angle + arrowAngle)
      );
      ctx.stroke();
    };

    // Helper function to draw a circle
    const drawCircle = (ctx: CanvasRenderingContext2D, center: { x: number; y: number }, radius: number) => {
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
      ctx.stroke();
    };

    ctx.globalAlpha = data.type === 'highlighter' ? 0.5 : 1;
    ctx.strokeStyle = data.color;
    ctx.lineWidth = data.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (data.type) {
      case 'pen':
      case 'highlighter':
        if (data.points && data.points.length > 1) {
          ctx.beginPath();
          ctx.moveTo(data.points[0].x, data.points[0].y);
          for (let i = 1; i < data.points.length; i++) {
            ctx.lineTo(data.points[i].x, data.points[i].y);
          }
          ctx.stroke();
        }
        break;
      
      case 'arrow':
        if (data.startPoint && data.endPoint) {
          drawArrow(ctx, data.startPoint, data.endPoint);
        }
        break;
      
      case 'circle':
        if (data.center && data.radius) {
          drawCircle(ctx, data.center, data.radius);
        }
        break;
      
      case 'clear':
        if (canvas) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        break;
    }

    ctx.globalAlpha = 1;
  }, []);

  // Expose drawAnnotation method for external use
  useEffect(() => {
    (window as any).drawAnnotation = drawAnnotation;
    console.log('✅ Global drawAnnotation function set for user canvas');
  }, [drawAnnotation]);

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
    } else if (currentTool === 'arrow' || currentTool === 'circle' || currentTool === 'square' || currentTool === 'smart-highlight' || currentTool === 'zoom-area') {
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
            ctx.strokeStyle = annotation.type === 'highlighter' ? annotation.color + '80' : annotation.color;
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
    } else if ((currentTool === 'circle' || currentTool === 'square' || currentTool === 'arrow' || currentTool === 'smart-highlight' || currentTool === 'zoom-area') && startPoint) {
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
      } else if (currentTool === 'smart-highlight') {
        // Draw Smart Highlight preview - glowing rectangle with enhanced visibility
        const width = coords.x - startPoint.x;
        const height = coords.y - startPoint.y;
        
        // Semi-transparent bright background
        ctx.fillStyle = currentColor + '40';
        ctx.fillRect(startPoint.x, startPoint.y, width, height);
        
        // Glowing border effect
        ctx.strokeStyle = currentColor;
        ctx.lineWidth = brushSize * 2;
        ctx.shadowColor = currentColor;
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.rect(startPoint.x, startPoint.y, width, height);
        ctx.stroke();
        
        // Reset shadow
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
      } else if (currentTool === 'zoom-area') {
        // Draw Zoom Area preview - dashed rectangle with magnifying glass effect
        const width = coords.x - startPoint.x;
        const height = coords.y - startPoint.y;
        
        // Dashed border
        ctx.strokeStyle = currentColor;
        ctx.lineWidth = brushSize;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.rect(startPoint.x, startPoint.y, width, height);
        ctx.stroke();
        ctx.setLineDash([]);
        
        // Add magnifying glass icon in corner
        const iconSize = 20;
        const iconX = startPoint.x + width - iconSize - 5;
        const iconY = startPoint.y + 5;
        ctx.beginPath();
        ctx.arc(iconX, iconY + 8, 8, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(iconX + 6, iconY + 14);
        ctx.lineTo(iconX + 10, iconY + 18);
        ctx.stroke();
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
      
      // Send the moved annotation data
      const movedAnnotation = storedAnnotations.find(a => a.id === selectedAnnotation);
      if (movedAnnotation) {
        const updatedAnnotation = { ...movedAnnotation };
        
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
          updatedAnnotation.points = updatedAnnotation.points.map(point => ({ x: point.x + offsetX, y: point.y + offsetY }));
        }
        
        onAnnotation?.(updatedAnnotation);
      }
      
      setIsDragging(false);
      setSelectedAnnotation(null);
      setDragOffset({ x: 0, y: 0 });
      return;
    }

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      annotationData = {
        type: currentTool,
        points: [...currentPath, coords],
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
    } else if (currentTool === 'arrow' && startPoint) {
      annotationData = {
        type: 'arrow',
        startPoint,
        endPoint: coords,
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
    } else if (currentTool === 'circle' && startPoint) {
      const radius = Math.sqrt(
        Math.pow(coords.x - startPoint.x, 2) + Math.pow(coords.y - startPoint.y, 2)
      );
      
      annotationData = {
        type: 'circle',
        center: startPoint,
        radius,
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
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
    } else if (currentTool === 'smart-highlight' && startPoint) {
      const width = coords.x - startPoint.x;
      const height = coords.y - startPoint.y;
      
      annotationData = {
        type: 'smart-highlight',
        startPoint,
        width,
        height,
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
    } else if (currentTool === 'zoom-area' && startPoint) {
      const width = coords.x - startPoint.x;
      const height = coords.y - startPoint.y;
      
      annotationData = {
        type: 'zoom-area',
        startPoint,
        width,
        height,
        color: currentColor,
        size: brushSize,
        id: generateId()
      };
    } else {
      return;
    }

    onAnnotation?.(annotationData);
    
    // Store the annotation locally for redrawing during previews
    setStoredAnnotations(prev => [...prev, annotationData]);
    
    setCurrentPath([]);
    setStartPoint(null);
  }, [isDrawing, isAdmin, currentTool, currentPath, currentColor, brushSize, startPoint, onAnnotation, getCanvasCoordinates, isDragging, selectedAnnotation, dragOffset, moveAnnotation, storedAnnotations, generateId]);

  // Tools Panel Component
  const ToolsPanel = () => (
    <div className="space-y-4">
      <h4 className="font-medium text-gray-900">Annotation Tools</h4>
      
      {/* Drawing Tools */}
      <div>
        <p className="text-sm font-medium text-gray-700 mb-2">Drawing Tools</p>
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant={currentTool === 'pen' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('pen')}
            className="flex items-center justify-center"
            title="Pen"
          >
            ✏️
          </Button>
          <Button
            variant={currentTool === 'highlighter' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('highlighter')}
            className="flex items-center justify-center"
            title="Highlighter"
          >
            🖍️
          </Button>
          <Button
            variant={currentTool === 'arrow' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('arrow')}
            className="flex items-center justify-center"
            title="Arrow"
          >
            ➡️
          </Button>
          <Button
            variant={currentTool === 'circle' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('circle')}
            className="flex items-center justify-center"
            title="Circle"
          >
            ⭕
          </Button>
          <Button
            variant={currentTool === 'square' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('square')}
            className="flex items-center justify-center"
            title="Square"
          >
            ⬜
          </Button>
          <Button
            variant={currentTool === 'text' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('text')}
            className="flex items-center justify-center"
            title="Text"
          >
            📝
          </Button>
          <Button
            variant={currentTool === 'move' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('move')}
            className="flex items-center justify-center"
            title="Move Tool"
          >
            ↔️
          </Button>

        </div>
      </div>

      <Separator />

      {/* Advanced Tools */}
      <div>
        <p className="text-sm font-medium text-gray-700 mb-2">Advanced Tools</p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={currentTool === 'smart-highlight' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('smart-highlight')}
            className="flex items-center justify-center"
            title="Smart Highlight - Highlight and enhance specific areas"
          >
            🔦
          </Button>
          <Button
            variant={currentTool === 'zoom-area' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCurrentTool('zoom-area')}
            className="flex items-center justify-center"
            title="Zoom Area - Focus on specific regions"
          >
            🔍
          </Button>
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
      <div className="space-y-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            // Use the external clear handler if provided, otherwise use internal clear
            if (onClearCanvas) {
              onClearCanvas();
            } else {
              clearCanvas();
            }
          }}
          className="w-full"
        >
          Clear All
        </Button>
        
        <Button
          variant={isFrozen ? "default" : "outline"}
          size="sm"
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
          className="w-full"
        >
          {isFrozen ? '🔓 Unfreeze Screen' : '❄️ Freeze Screen'}
        </Button>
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