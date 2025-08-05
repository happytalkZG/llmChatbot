export interface ToolParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description: string;
  required: boolean;
  defaultValue?: any;
  // object나 array 타입일 경우 하위 속성들
  properties?: ToolParameter[];
  // array 타입일 경우 아이템 타입
  items?: {
    type: 'string' | 'number' | 'boolean' | 'object';
    properties?: ToolParameter[];
  };
}

export interface Tool {
  id: string;
  name: string;
  description: string;
  category: 'search' | 'code' | 'file' | 'image' | 'web' | 'custom';
  enabled: boolean;
  apiUrl: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  parameters: ToolParameter[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ToolFormData {
  name: string;
  description: string;
  category: Tool['category'];
  enabled: boolean;
  apiUrl: string;
  method: Tool['method'];
  headers?: Record<string, string>;
  parameters: ToolParameter[];
}