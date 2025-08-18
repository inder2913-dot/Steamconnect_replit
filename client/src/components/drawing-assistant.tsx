import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Lightbulb, Target, Zap, CheckCircle, AlertCircle, TrendingUp } from 'lucide-react';

export interface DrawingFeedback {
  type: 'suggestion' | 'correction' | 'success' | 'warning';
  message: string;
  action?: string;
  confidence?: number;
}

export interface DrawingStats {
  totalAnnotations: number;
  accuracy: number;
  avgSize: number;
  toolUsage: Record<string, number>;
}

interface DrawingAssistantProps {
  currentTool: string;
  currentColor: string;
  brushSize: number;
  onFeedback: (feedback: DrawingFeedback) => void;
  onSuggestion: (suggestion: { tool?: string; color?: string; size?: number }) => void;
  isDrawing: boolean;
  lastAnnotation?: any;
}

export function DrawingAssistant({
  currentTool,
  currentColor,
  brushSize,
  onFeedback,
  onSuggestion,
  isDrawing,
  lastAnnotation
}: DrawingAssistantProps) {
  const [feedback, setFeedback] = useState<DrawingFeedback[]>([]);
  const [stats, setStats] = useState<DrawingStats>({
    totalAnnotations: 0,
    accuracy: 0,
    avgSize: 3,
    toolUsage: {}
  });
  const [currentSuggestion, setCurrentSuggestion] = useState<string>('');
  const [assistantMode, setAssistantMode] = useState<'minimal' | 'guided' | 'expert'>('guided');

  // Real-time drawing analysis
  useEffect(() => {
    if (isDrawing) {
      analyzeDrawingPattern();
    }
  }, [isDrawing, currentTool, brushSize]);

  // Analyze completed annotations
  useEffect(() => {
    if (lastAnnotation) {
      analyzeAnnotation(lastAnnotation);
      updateStats(lastAnnotation);
    }
  }, [lastAnnotation]);

  const analyzeDrawingPattern = () => {
    const suggestions: DrawingFeedback[] = [];

    // Tool-specific guidance
    switch (currentTool) {
      case 'pen':
        if (brushSize > 5) {
          suggestions.push({
            type: 'suggestion',
            message: 'Consider using a smaller brush for precise annotations',
            action: 'Reduce brush size to 2-3 for better precision'
          });
        }
        setCurrentSuggestion('Draw smoothly for clear annotations');
        break;

      case 'highlighter':
        if (brushSize < 8) {
          suggestions.push({
            type: 'suggestion',
            message: 'Highlighter works best with larger brush sizes',
            action: 'Increase brush size to 8-12 for effective highlighting'
          });
        }
        setCurrentSuggestion('Use broad strokes to highlight areas');
        break;

      case 'arrow':
        setCurrentSuggestion('Point to specific areas for clear guidance');
        break;

      case 'circle':
        setCurrentSuggestion('Draw circles around key elements');
        break;

      case 'square':
        setCurrentSuggestion('Frame important sections with rectangles');
        break;

      case 'smart-highlight':
        setCurrentSuggestion('Smart highlight will detect important areas automatically');
        break;

      case 'zoom-area':
        setCurrentSuggestion('Select areas for detailed inspection');
        break;
    }

    // Color recommendations
    if (currentColor === '#EF4444' && currentTool === 'highlighter') {
      suggestions.push({
        type: 'suggestion',
        message: 'Consider using yellow for highlighting',
        action: 'Yellow highlights are more visible on camera feeds'
      });
    }

    // Update feedback
    suggestions.forEach(onFeedback);
  };

  const analyzeAnnotation = (annotation: any) => {
    const newFeedback: DrawingFeedback[] = [];

    // Size analysis
    if (annotation.type === 'circle' && annotation.radius) {
      if (annotation.radius < 10) {
        newFeedback.push({
          type: 'warning',
          message: 'Circle might be too small to see clearly on user screen',
          confidence: 0.8
        });
      } else if (annotation.radius > 50) {
        newFeedback.push({
          type: 'suggestion',
          message: 'Large circles work great for highlighting major areas',
          confidence: 0.9
        });
      }
    }

    // Position analysis
    if (annotation.type === 'square' && annotation.width && annotation.height) {
      const aspectRatio = annotation.width / annotation.height;
      if (aspectRatio > 3 || aspectRatio < 0.3) {
        newFeedback.push({
          type: 'correction',
          message: 'Rectangle shape seems stretched - consider adjusting proportions',
          confidence: 0.7
        });
      }
    }

    // Success feedback
    newFeedback.push({
      type: 'success',
      message: `${annotation.type.charAt(0).toUpperCase() + annotation.type.slice(1)} annotation created successfully`,
      confidence: 1.0
    });

    setFeedback(prev => [...prev.slice(-4), ...newFeedback]);
  };

  const updateStats = (annotation: any) => {
    setStats(prev => ({
      ...prev,
      totalAnnotations: prev.totalAnnotations + 1,
      toolUsage: {
        ...prev.toolUsage,
        [annotation.type]: (prev.toolUsage[annotation.type] || 0) + 1
      }
    }));
  };

  const getToolIcon = (type: string) => {
    switch (type) {
      case 'suggestion': return <Lightbulb className="w-4 h-4 text-yellow-500" />;
      case 'correction': return <AlertCircle className="w-4 h-4 text-orange-500" />;
      case 'success': return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'warning': return <AlertCircle className="w-4 h-4 text-red-500" />;
      default: return <Target className="w-4 h-4" />;
    }
  };

  const getMostUsedTool = () => {
    const entries = Object.entries(stats.toolUsage);
    if (entries.length === 0) return 'pen';
    return entries.reduce((a, b) => stats.toolUsage[a[0]] > stats.toolUsage[b[0]] ? a : b)[0];
  };

  const clearFeedback = () => {
    setFeedback([]);
  };

  return (
    <Card className="w-full bg-slate-50 dark:bg-slate-900">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Zap className="w-4 h-4 text-blue-500" />
            Drawing Assistant
          </CardTitle>
          <div className="flex gap-1">
            {['minimal', 'guided', 'expert'].map((mode) => (
              <Button
                key={mode}
                variant={assistantMode === mode ? 'default' : 'ghost'}
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => setAssistantMode(mode as any)}
              >
                {mode}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-3 text-sm">
        {/* Current Drawing Guidance */}
        {isDrawing && currentSuggestion && (
          <div className="p-2 bg-blue-50 dark:bg-blue-950 rounded-md border-l-2 border-blue-400">
            <div className="flex items-center gap-2">
              <Target className="w-3 h-3 text-blue-500" />
              <span className="text-blue-700 dark:text-blue-300 text-xs">
                {currentSuggestion}
              </span>
            </div>
          </div>
        )}

        {/* Real-time Feedback */}
        {assistantMode !== 'minimal' && (
          <div className="space-y-2">
            {feedback.slice(-3).map((item, index) => (
              <div
                key={index}
                className={`p-2 rounded-md text-xs ${
                  item.type === 'success' ? 'bg-green-50 dark:bg-green-950 border-l-2 border-green-400' :
                  item.type === 'warning' ? 'bg-red-50 dark:bg-red-950 border-l-2 border-red-400' :
                  item.type === 'correction' ? 'bg-orange-50 dark:bg-orange-950 border-l-2 border-orange-400' :
                  'bg-yellow-50 dark:bg-yellow-950 border-l-2 border-yellow-400'
                }`}
              >
                <div className="flex items-start gap-2">
                  {getToolIcon(item.type)}
                  <div className="flex-1">
                    <div className={`${
                      item.type === 'success' ? 'text-green-700 dark:text-green-300' :
                      item.type === 'warning' ? 'text-red-700 dark:text-red-300' :
                      item.type === 'correction' ? 'text-orange-700 dark:text-orange-300' :
                      'text-yellow-700 dark:text-yellow-300'
                    }`}>
                      {item.message}
                    </div>
                    {item.action && (
                      <div className="text-gray-600 dark:text-gray-400 mt-1 text-xs">
                        💡 {item.action}
                      </div>
                    )}
                  </div>
                  {item.confidence && (
                    <Badge variant="outline" className="text-xs">
                      {Math.round(item.confidence * 100)}%
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Expert Mode Statistics */}
        {assistantMode === 'expert' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                Session Stats
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 px-2 text-xs"
                onClick={clearFeedback}
              >
                Clear
              </Button>
            </div>
            
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="font-medium">Total</div>
                <div className="text-lg font-bold text-blue-600">{stats.totalAnnotations}</div>
              </div>
              <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="font-medium">Most Used</div>
                <div className="text-sm font-bold text-green-600 capitalize">
                  {getMostUsedTool()}
                </div>
              </div>
            </div>

            {/* Tool Usage Chart */}
            {Object.keys(stats.toolUsage).length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-medium">Tool Usage</div>
                {Object.entries(stats.toolUsage).map(([tool, count]) => (
                  <div key={tool} className="flex items-center justify-between text-xs">
                    <span className="capitalize">{tool}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-blue-500"
                          style={{ 
                            width: `${Math.min(100, (count / Math.max(...Object.values(stats.toolUsage))) * 100)}%` 
                          }}
                        />
                      </div>
                      <span className="w-4 text-right">{count}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default DrawingAssistant;