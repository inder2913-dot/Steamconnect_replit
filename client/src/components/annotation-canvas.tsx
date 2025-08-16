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
  toolsOnly?: boolean;
}

export function AnnotationCanvas({ 
  width, 
  height, 
  isAdmin, 
  onAnnotation,
  className,
  toolsOnly = false
}: AnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentTool, setCurrentTool] = useState<'pen' | 'highlighter' | 'arrow' | 'circle' | 'square' | 'text'>('pen');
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

  // Clear canvas function
  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    onAnnotation?.({ type: 'clear', color: '', size: 0 });
  }, [onAnnotation]);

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
          fontSize: brushSize * 4
        };
        onAnnotation?.(annotationData);
      }
      setIsDrawing(false);
    }
  }, [isAdmin, currentTool, currentColor, brushSize, onAnnotation, getCanvasCoordinates]);

  // Continue drawing
  const draw = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isAdmin) return;
    
    e.preventDefault();
    const coordsResult = getCanvasCoordinates(e);
    const coords = { x: coordsResult.x, y: coordsResult.y };

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      setCurrentPath(prev => [...prev, coords]);
      
      // Draw on canvas in real-time
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx && currentPath.length > 0) {
        ctx.strokeStyle = currentTool === 'highlighter' ? currentColor + '80' : currentColor;
        ctx.lineWidth = brushSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        ctx.beginPath();
        ctx.moveTo(currentPath[currentPath.length - 1].x, currentPath[currentPath.length - 1].y);
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
      }
    }
  }, [isDrawing, isAdmin, currentTool, currentPath, currentColor, brushSize, getCanvasCoordinates]);

  // Stop drawing
  const stopDrawing = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isAdmin) return;
    
    e.preventDefault();
    setIsDrawing(false);
    
    const coordsResult = getCanvasCoordinates(e);
    const coords = { x: coordsResult.x, y: coordsResult.y };
    let annotationData: AnnotationData;

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      annotationData = {
        type: currentTool,
        points: [...currentPath, coords],
        color: currentColor,
        size: brushSize
      };
    } else if (currentTool === 'arrow' && startPoint) {
      annotationData = {
        type: 'arrow',
        startPoint,
        endPoint: coords,
        color: currentColor,
        size: brushSize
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
        size: brushSize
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
        size: brushSize
      };
    } else {
      return;
    }

    onAnnotation?.(annotationData);
    setCurrentPath([]);
    setStartPoint(null);
  }, [isDrawing, isAdmin, currentTool, currentPath, currentColor, brushSize, startPoint, onAnnotation, getCanvasCoordinates]);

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
          onClick={clearCanvas}
          className="w-full"
        >
          Clear All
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
    <>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className={cn('absolute top-0 left-0 cursor-crosshair', className)}
        style={{ zIndex: 10 }}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
        onTouchStart={startDrawing}
        onTouchMove={draw}
        onTouchEnd={stopDrawing}
      />
      
      {/* Annotation Tools Panel - positioned at bottom right */}
      <div className="absolute bottom-4 right-4 w-72 bg-gray-50 rounded-lg p-4" style={{ zIndex: 1000 }}>
        <ToolsPanel />
      </div>
    </>
  );
}