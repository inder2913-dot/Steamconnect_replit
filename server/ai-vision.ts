import OpenAI from 'openai';

if (!process.env.OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY environment variable is required');
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface AIAnalysisResult {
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

export class AIVisionService {
  
  async analyzeImage(
    base64Image: string, 
    analysisType: 'general' | 'troubleshooting' | 'text-focus' | 'equipment' = 'general',
    context?: string
  ): Promise<AIAnalysisResult> {
    try {
      const prompt = this.getPromptForAnalysisType(analysisType, context);
      
      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: prompt
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/jpeg;base64,${base64Image}`,
                  detail: "high"
                }
              }
            ]
          }
        ],
        max_tokens: 2000,
        temperature: 0.1,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No response from AI vision service');
      }

      return this.parseAIResponse(content, analysisType);
    } catch (error) {
      console.error('AI Vision Analysis Error:', error);
      throw new Error('Failed to analyze image with AI');
    }
  }

  private getPromptForAnalysisType(type: string, context?: string): string {
    const basePrompt = `You are an expert remote assistance AI helping agents support users through video calls. Analyze this image and respond in JSON format.`;
    
    switch (type) {
      case 'troubleshooting':
        return `${basePrompt}

Focus on identifying technical issues, error messages, equipment problems, or anything that might need troubleshooting. Look for:
- Error codes or messages
- Equipment malfunctions
- Warning lights or indicators
- Damaged components
- Setup or configuration issues

${context ? `Context: ${context}` : ''}

Respond with JSON:
{
  "objects": [{"name": "object_name", "confidence": 0.9, "description": "detailed description", "location": "position in image"}],
  "text": {"detected": "any visible text", "context": "what the text relates to"},
  "troubleshooting": {
    "issues": ["list of identified problems"],
    "suggestions": ["specific troubleshooting steps"],
    "severity": "low|medium|high"
  },
  "smartSuggestions": ["actionable advice for the agent"],
  "analysisType": "troubleshooting"
}`;

      case 'text-focus':
        return `${basePrompt}

Focus on detecting and reading all visible text in the image. Look for:
- Screen text and menus
- Labels and signs
- Error messages
- Instructions
- Serial numbers or codes
- Handwritten text

${context ? `Context: ${context}` : ''}

Respond with JSON:
{
  "objects": [{"name": "object_name", "confidence": 0.9, "description": "brief description"}],
  "text": {"detected": "all readable text", "context": "what this text is about"},
  "smartSuggestions": ["how to use this text information"],
  "analysisType": "text-focus"
}`;

      case 'equipment':
        return `${basePrompt}

Focus on identifying equipment, machinery, devices, and technical components. Look for:
- Brand names and model numbers
- Equipment type and function
- Condition and status
- Connections and ports
- Control panels and interfaces

${context ? `Context: ${context}` : ''}

Respond with JSON:
{
  "objects": [{"name": "equipment_name", "confidence": 0.9, "description": "technical details", "location": "position"}],
  "text": {"detected": "model numbers, labels", "context": "equipment identification"},
  "smartSuggestions": ["technical guidance for this equipment"],
  "analysisType": "equipment"
}`;

      default: // general
        return `${basePrompt}

Provide a comprehensive analysis of everything visible in the image. Identify:
- All objects and their purpose
- Any visible text or labels
- The overall context or situation
- Anything that might be helpful for remote assistance

${context ? `Context: ${context}` : ''}

Respond with JSON:
{
  "objects": [{"name": "object_name", "confidence": 0.9, "description": "what it is and why it matters"}],
  "text": {"detected": "any readable text", "context": "relevance of the text"},
  "smartSuggestions": ["helpful insights for the agent"],
  "analysisType": "general"
}`;
    }
  }

  private parseAIResponse(content: string, analysisType: string): AIAnalysisResult {
    try {
      // Try to extract JSON from the response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          objects: parsed.objects || [],
          text: parsed.text,
          troubleshooting: parsed.troubleshooting,
          smartSuggestions: parsed.smartSuggestions || [],
          analysisType: analysisType as any
        };
      }
    } catch (error) {
      console.error('Error parsing AI response:', error);
    }

    // Fallback: parse as plain text
    return {
      objects: [{ 
        name: 'Analysis', 
        confidence: 0.8, 
        description: content.substring(0, 200) + (content.length > 200 ? '...' : '')
      }],
      smartSuggestions: [content.length > 200 ? content.substring(0, 300) + '...' : content],
      analysisType: analysisType as any
    };
  }

  async generateSmartSuggestions(
    analysisResult: AIAnalysisResult, 
    sessionContext?: string
  ): Promise<string[]> {
    try {
      const contextPrompt = `Based on this analysis from a remote assistance session:
Objects found: ${analysisResult.objects.map(o => o.name).join(', ')}
Text detected: ${analysisResult.text?.detected || 'None'}
${analysisResult.troubleshooting ? `Issues: ${analysisResult.troubleshooting.issues.join(', ')}` : ''}
${sessionContext ? `Session context: ${sessionContext}` : ''}

Provide 3-5 specific, actionable suggestions for the remote assistance agent to help the user effectively.`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: contextPrompt }],
        max_tokens: 300,
        temperature: 0.3,
      });

      const suggestions = response.choices[0]?.message?.content
        ?.split('\n')
        .filter(line => line.trim())
        .map(line => line.replace(/^\d+\.\s*/, '').replace(/^-\s*/, ''))
        .filter(line => line.length > 10) || [];

      return suggestions.slice(0, 5);
    } catch (error) {
      console.error('Error generating smart suggestions:', error);
      return analysisResult.smartSuggestions;
    }
  }
}

export const aiVisionService = new AIVisionService();