import { config } from '../config/env';
import type { Rag } from '../types/rag';

const API_BASE_URL = config.API_HOST;

class RagAPI {
  // RAG 목록 조회
  async getRags(): Promise<Rag[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/rag/documents`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch rags: ${response.statusText}`);
      }

      const data = await response.json();
      let documents = [];

      if (Array.isArray(data)) {
        documents = data;
      } else if (data.data && Array.isArray(data.data)) {
        documents = data.data;
      } else if (data.documents && Array.isArray(data.documents)) {
        documents = data.documents;
      } else {
        console.warn('Unexpected response format:', data);
        return [];
      }

      // MongoDB _id를 id로 매핑
      return documents.map((doc: any) => ({
        ...doc,
        id: doc._id || doc.id,
        enabled: doc.enabled !== undefined ? doc.enabled : true,
      }));
    } catch (error) {
      console.error('Error fetching rags:', error);
      throw error;
    }
  }

  // RAG 생성
  async createRag(rag: Omit<Rag, 'createdAt' | 'updatedAt'>): Promise<Rag> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/rag/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(rag),
      });

      if (!response.ok) {
        throw new Error(`Failed to create rag: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        ...data,
        id: data._id || data.id,
        enabled: data.enabled !== undefined ? data.enabled : true,
      };
    } catch (error) {
      console.error('Error creating rag:', error);
      throw error;
    }
  }

  // RAG 수정
  async updateRag(id: string, rag: Partial<Rag>): Promise<Rag> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/rag/documents/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(rag),
      });

      if (!response.ok) {
        throw new Error(`Failed to update rag: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        ...data,
        id: data._id || data.id,
      };
    } catch (error) {
      console.error('Error updating rag:', error);
      throw error;
    }
  }

  // RAG 삭제
  async deleteRag(id: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/rag/documents/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to delete rag: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error deleting rag:', error);
      throw error;
    }
  }
}

export const ragAPI = new RagAPI();
