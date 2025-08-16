import { useRef, useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

export interface AnnotationData {
  type: 'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text' | 'clear';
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
}

interface AnnotationCanvasProps {
  width: number;
  height: number;
  isAdmin: boolean;
  onAnnotation?: (data: AnnotationData) => void;
  className?: string;
}

export function AnnotationCanvas({ 
  width, 
  height, 
  isAdmin, 
  onAnnotation,
  className 
}: AnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentTool, setCurrentTool] = useState<'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text'>('pen');
  const [textInput, setTextInput] = useState('');
  const [currentColor, setCurrentColor] = useState('#EF4444');
  const [brushSize, setBrushSize] = useState(3);
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>([]);
  const [startPoint, setStartPoint] = useState<{ x: number; y: number } | null>(null);

  const colors = [
    { name: 'Red', value: '#EF4444' },
    { name: 'Blue', value: '#2563EB' },
    { name: 'Green', value: '#10B981' },
    { name: 'Yellow', value: '#F59E0B' },
    { name: 'Black', value: '#000000' },
  ];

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
    
    // Check if coordinates are outside canvas boundaries
    const isOutside = x < 0 || y < 0 || x > canvas.width || y > canvas.height;

    return {
      x: Math.max(0, Math.min(canvas.width, x)),
      y: Math.max(0, Math.min(canvas.height, y)),
      isOutside
    };
  }, []);

  const finishCurrentAnnotation = useCallback(() => {
    if (!isDrawing || currentPath.length === 0) return;
    
    // Only finish pen/highlighter annotations
    if (currentTool !== 'pen' && currentTool !== 'highlighter') return;
    
    console.log('Agent: Finishing current annotation with', currentPath.length, 'points');
    
    const annotationData: AnnotationData = {
      type: currentTool,
      points: currentPath,
      color: currentColor,
      size: brushSize
    };
    
    onAnnotation?.(annotationData);
    setCurrentPath([]);
    setIsDrawing(false);
  }, [isDrawing, currentPath, currentTool, currentColor, brushSize, onAnnotation]);

  const startDrawing = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isAdmin) return;
    
    e.preventDefault();
    setIsDrawing(true);
    
    const coordsResult = getCanvasCoordinates(e);
    const coords = { x: coordsResult.x, y: coordsResult.y };
    
    if (currentTool === 'pen' || currentTool === 'highlighter') {
      setCurrentPath([coords]);
    } else if (currentTool === 'arrow' || currentTool === 'circle' || currentTool === 'square') {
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
          fontSize: brushSize * 4 // Scale font size based on brush size
        };
        onAnnotation?.(annotationData);
      }
      setIsDrawing(false);
    }
  }, [isAdmin, currentTool, getCanvasCoordinates]);

  const draw = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isAdmin) return;
    
    e.preventDefault();
    const coordsResult = getCanvasCoordinates(e);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;

    // If mouse is outside canvas bounds, end the current annotation
    if (coordsResult.isOutside && (currentTool === 'pen' || currentTool === 'highlighter')) {
      console.log('Agent: Annotation went outside canvas bounds, ending stroke');
      finishCurrentAnnotation();
      return;
    }

    const coords = { x: coordsResult.x, y: coordsResult.y };

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      const newPath = [...currentPath, coords];
      setCurrentPath(newPath);

      // Draw current stroke
      ctx.globalAlpha = currentTool === 'highlighter' ? 0.5 : 1;
      ctx.strokeStyle = currentColor;
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (newPath.length > 1) {
        ctx.beginPath();
        ctx.moveTo(newPath[newPath.length - 2].x, newPath[newPath.length - 2].y);
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
      }
    }
  }, [isDrawing, isAdmin, currentTool, currentPath, currentColor, brushSize, getCanvasCoordinates, finishCurrentAnnotation]);

  // Handle mouse leaving canvas area - auto-end current annotation
  const handleMouseLeave = useCallback(() => {
    if (isDrawing && (currentTool === 'pen' || currentTool === 'highlighter') && currentPath.length > 0) {
      console.log('Agent: Mouse left canvas, auto-ending current annotation');
      finishCurrentAnnotation();
    }
  }, [isDrawing, currentTool, currentPath, finishCurrentAnnotation]);

  const stopDrawing = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isAdmin) return;
    
    e.preventDefault();
    setIsDrawing(false);
    
    const coordsResult = getCanvasCoordinates(e);
    const coords = { x: coordsResult.x, y: coordsResult.y };
    let annotationData: AnnotationData;

    console.log('Agent: stopDrawing called with coords:', coords, 'currentTool:', currentTool);

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      annotationData = {
        type: currentTool,
        points: [...currentPath, coords],
        color: currentColor,
        size: brushSize
      };
      console.log('Agent: Created pen/highlighter annotation with', annotationData.points?.length, 'points');
    } else if (currentTool === 'arrow' && startPoint) {
      annotationData = {
        type: 'arrow',
        startPoint,
        endPoint: coords,
        color: currentColor,
        size: brushSize
      };
      
      // Draw arrow on canvas
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        drawArrow(ctx, startPoint, coords);
      }
      console.log('Agent: Created arrow annotation');
    } else if (currentTool === 'circle' && startPoint) {
      const radius = Math.sqrt(
        Math.pow(coords.x - startPoint.x, 2) + Math.pow(coords.y - startPoint.y, 2)
      );
      
      annotationData = {
        type: 'circle',
        center: startPoint,
        radius,
        color: currentColor,
        size: brushSize
      };
      
      // Draw circle on canvas
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        drawCircle(ctx, startPoint, radius);
      }
      console.log('Agent: Created circle annotation');
    } else if (currentTool === 'square' && startPoint) {
      const width = Math.abs(coords.x - startPoint.x);
      const height = Math.abs(coords.y - startPoint.y);
      
      annotationData = {
        type: 'square',
        startPoint,
        width,
        height,
        color: currentColor,
        size: brushSize
      };
      
      // Draw square on canvas
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        drawSquare(ctx, startPoint, width, height);
      }
      console.log('Agent: Created square annotation');
    } else {
      console.log('Agent: No annotation created - invalid tool or missing startPoint');
      return;
    }

    console.log('Agent: Sending annotation data:', annotationData);
    onAnnotation?.(annotationData);
    setCurrentPath([]);
    setStartPoint(null);
  }, [isDrawing, isAdmin, currentTool, currentPath, currentColor, brushSize, startPoint, onAnnotation, getCanvasCoordinates]);

  const drawArrow = (ctx: CanvasRenderingContext2D, start: { x: number; y: number }, end: { x: number; y: number }) => {
    ctx.strokeStyle = currentColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.fillStyle = currentColor;

    // Draw line
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    // Draw pointed arrowhead (filled triangle)
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const arrowLength = brushSize * 5; // Scale with brush size
    const arrowWidth = brushSize * 2.5;
    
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
  };

  const drawCircle = (ctx: CanvasRenderingContext2D, center: { x: number; y: number }, radius: number) => {
    ctx.strokeStyle = currentColor;
    ctx.lineWidth = brushSize;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
    ctx.stroke();
  };

  const drawSquare = (ctx: CanvasRenderingContext2D, start: { x: number; y: number }, width: number, height: number) => {
    ctx.strokeStyle = currentColor;
    ctx.lineWidth = brushSize;
    ctx.beginPath();
    // Draw square from top-left corner
    const x = Math.min(start.x, start.x + width);
    const y = Math.min(start.y, start.y + height);
    ctx.rect(x, y, Math.abs(width), Math.abs(height));
    ctx.stroke();
  };

  const drawText = (ctx: CanvasRenderingContext2D, point: { x: number; y: number }, text: string, fontSize: number = 16) => {
    ctx.fillStyle = currentColor;
    ctx.font = `bold ${fontSize}px Arial`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    
    // Add text background for better readability
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.strokeText(text, point.x, point.y);
    ctx.fillText(text, point.x, point.y);
  };

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      onAnnotation?.({ type: 'clear', color: '', size: 0 });
    }
  }, [onAnnotation]);

  const drawAnnotation = useCallback((data: AnnotationData) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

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
      
      case 'square':
        if (data.startPoint && data.width && data.height) {
          drawSquare(ctx, data.startPoint, data.width, data.height);
        }
        break;
      
      case 'text':
        if (data.startPoint && data.text) {
          drawText(ctx, data.startPoint, data.text, data.fontSize);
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

  // Global mouse event handling for boundary detection
  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!isDrawing || !isAdmin) return;
      
      const canvas = canvasRef.current;
      if (!canvas) return;
      
      const rect = canvas.getBoundingClientRect();
      const isOutsideCanvas = (
        e.clientX < rect.left || 
        e.clientX > rect.right || 
        e.clientY < rect.top || 
        e.clientY > rect.bottom
      );
      
      if (isOutsideCanvas && (currentTool === 'pen' || currentTool === 'highlighter') && currentPath.length > 0) {
        console.log('Agent: Global mouse move detected outside canvas, ending annotation');
        finishCurrentAnnotation();
      }
    };
    
    const handleGlobalMouseUp = () => {
      if (isDrawing && (currentTool === 'pen' || currentTool === 'highlighter') && currentPath.length > 0) {
        console.log('Agent: Global mouse up detected, ending annotation');
        finishCurrentAnnotation();
      }
    };
    
    if (isDrawing) {
      document.addEventListener('mousemove', handleGlobalMouseMove);
      document.addEventListener('mouseup', handleGlobalMouseUp);
    }
    
    return () => {
      document.removeEventListener('mousemove', handleGlobalMouseMove);
      document.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [isDrawing, isAdmin, currentTool, currentPath, finishCurrentAnnotation]);

  // Expose drawAnnotation method for external use
  useEffect(() => {
    (window as any).drawAnnotation = drawAnnotation;
  }, [drawAnnotation]);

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
    <div className="flex flex-col space-y-4">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className={cn('absolute top-0 left-0 cursor-crosshair', className)}
        style={{ zIndex: 10 }}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={stopDrawing}
        onMouseLeave={handleMouseLeave}
        onTouchStart={startDrawing}
        onTouchMove={draw}
        onTouchEnd={stopDrawing}
      />
      
      {/* Annotation Tools Panel */}
      <div className="bg-gray-50 rounded-lg p-4 space-y-4">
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
          </div>
        </div>

        {/* Colors */}
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Colors</p>
          <div className="flex space-x-2">
            {colors.map((color) => (
              <button
                key={color.value}
                onClick={() => setCurrentColor(color.value)}
                className={cn(
                  'w-6 h-6 rounded-full border-2 shadow-sm transition-all',
                  currentColor === color.value ? 'border-gray-900 scale-110' : 'border-white'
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
            onClick={clearCanvas}
            className="w-full"
          >
            <i className="fas fa-eraser mr-2" />
            Clear All
          </Button>
        </div>
      </div>
    </div>
  );
}
