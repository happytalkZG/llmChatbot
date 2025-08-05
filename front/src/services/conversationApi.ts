import { config } from '../config/env';

const API_BASE_URL = config.API_HOST;

export interface ConversationResponse {
  id: string;
  name: string;
  description?: string;
  isPublic?: boolean;
  createdAt: string;
  updatedAt?: string;
  _id?: string; // MongoDB support
  title?: string; // Alternative name field
}

export interface CreateConversationRequest {
  name: string;
  description?: string;
  isPublic?: boolean;
}

class ConversationAPI {
  // 대화 목록 조회
  async getConversations(): Promise<ConversationResponse[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/conversations`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(
          `Failed to fetch conversations: ${response.statusText}`
        );
      }

      const data = await response.json();

      // Handle both array response and object with data property
      if (Array.isArray(data)) {
        return data;
      } else if (data.data && Array.isArray(data.data)) {
        return data.data;
      } else if (data.conversations && Array.isArray(data.conversations)) {
        return data.conversations;
      } else {
        console.warn('Unexpected response format:', data);
        return [];
      }
    } catch (error) {
      console.error('Error fetching conversations:', error);
      throw error;
    }
  }

  // 특정 대화 조회
  async getConversation(id: string): Promise<ConversationResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/conversations/${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch conversation: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching conversation:', error);
      throw error;
    }
  }

  // 새 대화 생성
  async createConversation(
    data: CreateConversationRequest
  ): Promise<ConversationResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/conversations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(
          `Failed to create conversation: ${response.statusText}`
        );
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating conversation:', error);
      throw error;
    }
  }

  // 대화 삭제
  async deleteConversation(id: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/conversations/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(
          `Failed to delete conversation: ${response.statusText}`
        );
      }
    } catch (error) {
      console.error('Error deleting conversation:', error);
      throw error;
    }
  }
}

export const conversationAPI = new ConversationAPI();
