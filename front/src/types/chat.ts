export interface Message {
  id: string;
  role: 'user' | 'system' | 'model';
  content: string;
  timestamp: Date;
  type?:
    | 'text'
    | 'image'
    | 'code'
    | 'error'
    | 'loading'
    | 'tool_call'
    | 'tool_result';
  metadata?: {
    language?: string; // for code blocks
    toolName?: string; // for tool calls
    toolParams?: any; // for tool calls
    imageUrl?: string; // for images
    error?: string; // for errors
  };
}

export interface Chat {
  id: string;
  conversationId: string;
  title: string;
  description?: string;
  messages: Message[];
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface LLMSettings {
  model: string;
  temperature: number;
  maxTokens: number;
  topP: number;
}
