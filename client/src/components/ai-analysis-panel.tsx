import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';

import { 
  Eye, 
  FileText, 
  Wrench, 
  Lightbulb, 
  Loader2, 
  Camera,
  AlertTriangle,
  CheckCircle,
  Info
} from 'lucide-react';

interface AIAnalysisResult {
  objects: {
    name: string;
    confidence: number;
    description: string;
    location?: string;
  }[];
  text?: {
    detected: string;
    translation?: string;
    context: string;
  };
  troubleshooting?: {
    issues: string[];
    suggestions: string[];
    severity: 'low' | 'medium' | 'high';
  };
  smartSuggestions: string[];
  analysisType: 'general' | 'troubleshooting' | 'text-focus' | 'equipment';
}

interface AIAnalysisPanelProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  sessionId?: string;
  className?: string;
}

export function AIAnalysisPanel({ videoRef, sessionId, className }: AIAnalysisPanelProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastAnalysis, setLastAnalysis] = useState<AIAnalysisResult | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<AIAnalysisResult[]>([]);
  const { toast } = useToast();

  const captureVideoFrame = (): string | null => {
    if (!videoRef.current) {
      toast({
        title: "No Video Feed",
        description: "Please ensure the user's camera is connected.",
        variant: "destructive"
      });
      return null;
    }

    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);
    
    return canvas.toDataURL('image/jpeg', 0.8);
  };

  const performAnalysis = async (analysisType: string, context?: string, event?: React.MouseEvent) => {
    event?.preventDefault();
    event?.stopPropagation();
    
    if (isAnalyzing) return;
    
    const imageData = captureVideoFrame();
    if (!imageData) return;

    setIsAnalyzing(true);
    
    try {
      let endpoint = '/api/ai/analyze-image';
      if (analysisType === 'text-focus') {
        endpoint = '/api/ai/detect-text';
      } else if (analysisType === 'troubleshooting') {
        endpoint = '/api/ai/troubleshoot';
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          imageData,
          analysisType,
          context,
          sessionId
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result: AIAnalysisResult = await response.json();

      setLastAnalysis(result);
      setAnalysisHistory(prev => [result, ...prev.slice(0, 4)]); // Keep last 5 analyses
      
      toast({
        title: "AI Analysis Complete",
        description: `Found ${result.objects.length} objects and generated ${result.smartSuggestions.length} suggestions.`,
        variant: "default"
      });
    } catch (error) {
      console.error('Analysis error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      toast({
        title: "AI Analysis Failed",
        description: `Switched to Google Gemini AI for better reliability. Error: ${errorMessage}`,
        variant: "destructive"
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'high': return <AlertTriangle className="w-4 h-4 text-red-500" />;
      case 'medium': return <Info className="w-4 h-4 text-yellow-500" />;
      case 'low': return <CheckCircle className="w-4 h-4 text-green-500" />;
      default: return <Info className="w-4 h-4 text-blue-500" />;
    }
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Eye className="w-5 h-5" />
          <span>AI Vision Assistant</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* AI Analysis Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            onClick={(e) => performAnalysis('general', 'Identify and describe all objects, items, and visual elements in this image. Focus on recognizing common objects, tools, devices, and equipment.', e)}
            disabled={isAnalyzing}
            variant="outline"
            size="sm"
            data-testid="button-ai-scan-objects"
          >
            {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            Scan Objects
          </Button>
          
          <Button
            onClick={(e) => performAnalysis('text-focus', 'Extract and interpret all visible text in this image. Include any labels, signs, displays, or written content.', e)}
            disabled={isAnalyzing}
            variant="outline"
            size="sm"
            data-testid="button-ai-read-text"
          >
            {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Read Text
          </Button>
          
          <Button
            onClick={(e) => performAnalysis('troubleshooting', 'Analyze this image for potential technical issues, problems, or troubleshooting opportunities. Look for error indicators, damaged components, or areas requiring attention.', e)}
            disabled={isAnalyzing}
            variant="outline"
            size="sm"
            data-testid="button-ai-troubleshoot"
          >
            {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
            Troubleshoot
          </Button>
          
          <Button
            onClick={(e) => performAnalysis('equipment', 'Identify any technical equipment, devices, machinery, or electronic components in this image. Provide model information if recognizable.', e)}
            disabled={isAnalyzing}
            variant="outline"
            size="sm"
            data-testid="button-ai-identify-equipment"
          >
            {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            ID Equipment
          </Button>
        </div>

        {/* Analysis Results */}
        {lastAnalysis && (
          <ScrollArea className="h-64 w-full">
            <div className="space-y-3">
              {/* Objects Found */}
              {lastAnalysis.objects.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2">Objects Detected</h4>
                  {lastAnalysis.objects.map((obj, idx) => (
                    <div key={idx} className="bg-gray-50 dark:bg-gray-800 p-2 rounded text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{obj.name}</span>
                        <Badge variant="secondary" className="text-xs">
                          {Math.round(obj.confidence * 100)}%
                        </Badge>
                      </div>
                      <p className="text-gray-600 dark:text-gray-400">{obj.description}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Text Detection */}
              {lastAnalysis.text?.detected && (
                <div>
                  <h4 className="font-semibold text-sm mb-2">Text Found</h4>
                  <div className="bg-blue-50 dark:bg-blue-900/20 p-2 rounded text-xs">
                    <p className="font-mono">{lastAnalysis.text.detected}</p>
                    {lastAnalysis.text.context && (
                      <p className="text-gray-600 dark:text-gray-400 mt-1">{lastAnalysis.text.context}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Troubleshooting Results */}
              {lastAnalysis.troubleshooting && (
                <div>
                  <h4 className="font-semibold text-sm mb-2 flex items-center space-x-1">
                    {getSeverityIcon(lastAnalysis.troubleshooting.severity)}
                    <span>Issues Found</span>
                  </h4>
                  {lastAnalysis.troubleshooting.issues.map((issue, idx) => (
                    <div key={idx} className="bg-orange-50 dark:bg-orange-900/20 p-2 rounded text-xs mb-1">
                      {issue}
                    </div>
                  ))}
                  
                  {lastAnalysis.troubleshooting.suggestions.length > 0 && (
                    <div className="mt-2">
                      <h5 className="font-medium text-xs mb-1">Suggestions:</h5>
                      {lastAnalysis.troubleshooting.suggestions.map((suggestion, idx) => (
                        <div key={idx} className="bg-green-50 dark:bg-green-900/20 p-2 rounded text-xs mb-1">
                          {suggestion}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Smart Suggestions */}
              {lastAnalysis.smartSuggestions.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2 flex items-center space-x-1">
                    <Lightbulb className="w-4 h-4" />
                    <span>AI Suggestions</span>
                  </h4>
                  {lastAnalysis.smartSuggestions.map((suggestion, idx) => (
                    <div key={idx} className="bg-purple-50 dark:bg-purple-900/20 p-2 rounded text-xs mb-1">
                      {suggestion}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>
        )}

        {!lastAnalysis && !isAnalyzing && (
          <div className="text-center text-gray-500 py-8">
            <Eye className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Click any button above to analyze what the user is looking at</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}