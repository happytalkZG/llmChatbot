export interface Rag {
  _id?: string;
  title: string;
  category: string;
  content: string;
  enabled?: boolean;
  embedding?: {
    embeddingId?: string;
    status?: 'pending' | 'resolve' | 'reject';
  };
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface RagCategory {
  id: string;
  name: string;
  description?: string;
}
