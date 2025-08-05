import { config } from '../config/env';
import type { Tool } from '../types/tool';

const API_BASE_URL = config.API_HOST;

export interface ToolResponse {
  _id?: string; // MongoDB ID
  id?: string; // Alternative ID field
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  apiUrl: string;
  method: string;
  headers?: Record<string, string>;
  parameters: any[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateToolRequest {
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  apiUrl: string;
  method: string;
  headers?: Record<string, string>;
  parameters: any[];
}

export interface UpdateToolRequest {
  name?: string;
  description?: string;
  category?: string;
  enabled?: boolean;
  apiUrl?: string;
  method?: string;
  headers?: Record<string, string>;
  parameters?: any[];
}

class ToolAPI {
  // 도구 목록 조회
  async getTools(): Promise<Tool[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tools`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch tools: ${response.statusText}`);
      }

      const data = await response.json();

      // Handle different response formats
      let tools: ToolResponse[];
      if (Array.isArray(data)) {
        tools = data;
      } else if (data.data && Array.isArray(data.data)) {
        tools = data.data;
      } else if (data.tools && Array.isArray(data.tools)) {
        tools = data.tools;
      } else {
        console.warn('Unexpected tools response format:', data);
        return [];
      }

      const mappedTools = tools.map((tool) => ({
        id: tool._id || tool.id || '', // _id를 우선 사용
        name: tool.name,
        description: tool.description,
        category: tool.category as Tool['category'],
        enabled: tool.enabled,
        apiUrl: tool.apiUrl,
        method: tool.method as Tool['method'],
        headers: tool.headers,
        parameters: tool.parameters,
        createdAt: new Date(tool.createdAt),
        updatedAt: new Date(tool.updatedAt),
      }));

      // 최신 생성 순으로 정렬
      return mappedTools.sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
      );
    } catch (error) {
      console.error('Error fetching tools:', error);
      throw error;
    }
  }

  // 특정 도구 조회
  async getTool(id: string): Promise<Tool> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tools/${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch tool: ${response.statusText}`);
      }

      const tool: ToolResponse = await response.json();

      return {
        id: tool._id || tool.id || '', // _id를 우선 사용
        name: tool.name,
        description: tool.description,
        category: tool.category as Tool['category'],
        enabled: tool.enabled,
        apiUrl: tool.apiUrl,
        method: tool.method as Tool['method'],
        headers: tool.headers,
        parameters: tool.parameters,
        createdAt: new Date(tool.createdAt),
        updatedAt: new Date(tool.updatedAt),
      };
    } catch (error) {
      console.error('Error fetching tool:', error);
      throw error;
    }
  }

  // 도구 생성
  async createTool(data: CreateToolRequest): Promise<Tool> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tools`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(`Failed to create tool: ${response.statusText}`);
      }

      const tool: ToolResponse = await response.json();

      return {
        id: tool._id || tool.id || '', // _id를 우선 사용
        name: tool.name,
        description: tool.description,
        category: tool.category as Tool['category'],
        enabled: tool.enabled,
        apiUrl: tool.apiUrl,
        method: tool.method as Tool['method'],
        headers: tool.headers,
        parameters: tool.parameters,
        createdAt: new Date(tool.createdAt),
        updatedAt: new Date(tool.updatedAt),
      };
    } catch (error) {
      console.error('Error creating tool:', error);
      throw error;
    }
  }

  // 도구 수정
  async updateTool(id: string, data: UpdateToolRequest): Promise<Tool> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tools/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(`Failed to update tool: ${response.statusText}`);
      }

      const tool: ToolResponse = await response.json();

      return {
        id: tool._id || tool.id || '', // _id를 우선 사용
        name: tool.name,
        description: tool.description,
        category: tool.category as Tool['category'],
        enabled: tool.enabled,
        apiUrl: tool.apiUrl,
        method: tool.method as Tool['method'],
        headers: tool.headers,
        parameters: tool.parameters,
        createdAt: new Date(tool.createdAt),
        updatedAt: new Date(tool.updatedAt),
      };
    } catch (error) {
      console.error('Error updating tool:', error);
      throw error;
    }
  }

  // 도구 삭제
  async deleteTool(id: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tools/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to delete tool: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error deleting tool:', error);
      throw error;
    }
  }

  // 도구 활성화/비활성화 토글
  async toggleToolEnabled(id: string, enabled: boolean): Promise<Tool> {
    return this.updateTool(id, { enabled });
  }
}

export const toolAPI = new ToolAPI();
