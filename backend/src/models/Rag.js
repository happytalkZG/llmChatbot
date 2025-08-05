import mongoose from 'mongoose';

// RAG 문서 스키마 (청킹 기능이 추가된 지식 베이스)
const ragSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
    },
    // 카테고리
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    // 내용
    content: {
      type: String,
      required: true,
    },

    // 청크 정보
    chunks: [
      {
        content: {
          type: String,
          required: true,
        },
        startIndex: {
          type: Number,
          required: true,
        },
        endIndex: {
          type: Number,
          required: true,
        },
        chunkIndex: {
          type: Number,
          required: true,
        },
        embeddingId: {
          type: String,
          sparse: true,
        },
        metadata: {
          wordCount: Number,
          charCount: Number,
          hasCode: Boolean,
          hasKorean: Boolean,
          hasEnglish: Boolean,
          language: String,
        },
      },
    ],

    // 청킹 설정
    chunkingConfig: {
      strategy: {
        type: String,
        enum: ['fixed_size', 'sentence', 'paragraph', 'semantic'],
        default: 'fixed_size',
      },
      chunkSize: {
        type: Number,
        default: 500,
      },
      overlap: {
        type: Number,
        default: 100,
      },
      totalChunks: {
        type: Number,
        default: 0,
      },
    },

    embedding: {
      mainEmbeddingId: {
        type: String,
        sparse: true,
      },
      chunkEmbeddingIds: [
        {
          type: String,
        },
      ],
      status: {
        type: String,
        enum: ['pending', 'processing', 'completed', 'failed'],
        default: 'pending',
      },
      error: String,
    },
    
    // 전체 문서의 메타데이터 (청크가 없는 짧은 문서용)
    metadata: {
      wordCount: Number,
      charCount: Number,
      hasCode: Boolean,
      hasKorean: Boolean,
      hasEnglish: Boolean,
      hasChinese: Boolean,
      language: String,
    },
  },
  {
    timestamps: true,
  }
);

const Rag = mongoose.model('Rag', ragSchema);

export default Rag;
