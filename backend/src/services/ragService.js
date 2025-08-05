import Rag from '../models/Rag.js';
import embeddingService from './embeddingService.js';
import mongoose from 'mongoose';
import {
  chunkText,
  extractChunkMetadata,
  validateChunking,
} from '../utils/chunkingUtils.js';

// RAG 문서 생성
export const createDocument = async (body) => {
  try {
    const { title, category, content, chunkingStrategy = 'fixed_size' } = body;

    console.log({ content });
    // 1. 텍스트 청킹
    const chunks = chunkText(content, {
      strategy: chunkingStrategy,
      chunkSize: 500,
      overlap: 100,
      minChunkSize: 100,
    });

    console.log('여기까지? - chunks.length', chunks.length);
    // 2. 청킹 검증
    const validation = validateChunking(chunks, content);
    if (!validation.valid) {
      console.warn('청킹 검증 경고:', validation.issues);
    }

    // 3. 문서 생성
    const document = new Rag({
      title,
      category,
      content,
      chunks: chunks.map((chunk, index) => ({
        content: chunk.content,
        startIndex: chunk.startIndex,
        endIndex: chunk.endIndex,
        chunkIndex: index,
        metadata: extractChunkMetadata(chunk.content), // 각 청크별 메타데이터
      })),
      chunkingConfig: {
        strategy: chunkingStrategy,
        chunkSize: 500,
        overlap: 100,
        totalChunks: chunks.length,
      },
      embedding: {
        status: 'pending',
      },
    });

    await document.save();

    // 4. 모든 청크에 대한 임베딩 생성 (비동기)
    createChunkEmbeddings(document);

    return document;
  } catch (error) {
    throw error;
  }
};

// RAG 문서 목록 조회
export const getDocuments = async ({ page, limit, category }) => {
  const skip = (page - 1) * limit;
  const filter = {};

  if (category) {
    filter.category = category;
  }

  const [documents, total] = await Promise.all([
    Rag.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('-chunks'), // 청크 데이터는 제외 (성능 최적화)
    Rag.countDocuments(filter),
  ]);

  return {
    documents,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
};

// RAG 문서 단일 조회
export const getDocument = async (id) => {
  const document = await Rag.findOne({
    _id: id,
  });

  return document;
};

// 청크 임베딩 생성 (비동기)
async function createChunkEmbeddings(document) {
  try {
    const embeddingPromises = [];

    await Promise.all(
      document.chunks.map(async (chunk, index) => {
        const embeddingData = await embeddingService.createEmbedding({
          source_id: document._id.toString(),
          source_type: 'text',
          content: chunk.content,
          metadata: {
            documentId: document._id.toString(),
            chunkIndex: index,
            category: document.category,
            isChunk: true,
            chunkMetadata: chunk.metadata,
          },
        });

        chunk.embeddingId = embeddingData.id;
        document.embedding.chunkEmbeddingIds.push(embeddingData.id);
      })
    );

    // 전체 문서 요약 임베딩 (선택적)
    // const summaryText = document.content.substring(0, 1000); // 첫 1000자
    // const summaryPromise = embeddingService
    //   .createEmbedding({
    //     // sourcetree
    //     text: summaryText,
    //     metadata: {
    //       documentId: document._id.toString(),
    //       category: document.category,
    //       isSummary: true,
    //     },
    //   })
    //   .then(async (result) => {
    //     console.log({ result });
    //     document.embedding.mainEmbeddingId = result.id;
    //   })
    //   .catch((error) => {
    //     console.error('요약 임베딩 생성 실패:', error);
    //   });

    // embeddingPromises.push(summaryPromise);

    // 상태 업데이트
    document.embedding.status = 'completed';
    await document.save();

    console.log(
      `문서 ${document._id}의 ${document.chunks.length}개 청크 임베딩 완료`
    );
  } catch (error) {
    console.error('청크 임베딩 생성 중 오류:', error);
    document.embedding.status = 'failed';
    document.embedding.error = error.message;
    await document.save();
  }
}

// RAG 문서 수정
export const updateDocument = async (id, { category, content }) => {
  try {
    const document = await Rag.findOne({
      _id: id,
    });

    if (!document) {
      return null;
    }

    // 문서 업데이트
    if (category !== undefined) document.category = category;
    if (content !== undefined) {
      document.content = content;

      // 내용이 변경되면 청킹도 다시 수행
      const chunks = chunkText(content, {
        strategy: document.chunkingConfig?.strategy || 'fixed_size',
        chunkSize: document.chunkingConfig?.chunkSize || 500,
        overlap: document.chunkingConfig?.overlap || 100,
        minChunkSize: 100,
      });

      document.chunks = chunks.map((chunk, index) => ({
        content: chunk.content,
        startIndex: chunk.startIndex,
        endIndex: chunk.endIndex,
        chunkIndex: index,
        metadata: extractChunkMetadata(chunk.content),
      }));

      document.chunkingConfig.totalChunks = chunks.length;
      document.embedding.status = 'pending';
      document.embedding.chunkEmbeddingIds = [];
    }

    await document.save();

    // 내용이 변경된 경우 임베딩 재생성
    if (content !== undefined) {
      createChunkEmbeddings(document);
    }

    return document;
  } catch (error) {
    throw error;
  }
};

// RAG 문서 삭제
export const deleteDocument = async (ragId) => {
  try {
    const document = await Rag.findOne({
      _id: ragId,
    });

    if (!document) {
      return false;
    }

    // 모든 청크 임베딩 삭제
    if (document.embedding?.chunkEmbeddingIds?.length > 0) {
      try {
        await embeddingService.deleteEmbedding({
          collection_name: process.env.VECTOR_COLLECTION_NAME || 'embeddings',
          ids: document.embedding?.chunkEmbeddingIds,
        });
      } catch (embeddingError) {
        console.error(`임베딩 ${ragId} 삭제 실패:`, embeddingError);
      }
    }

    // 요약 임베딩 삭제
    if (document.embedding?.mainEmbeddingId) {
      try {
        await embeddingService.deleteEmbedding(
          document.embedding.mainEmbeddingId
        );
      } catch (embeddingError) {
        console.error('요약 임베딩 삭제 실패:', embeddingError);
      }
    }

    // 문서 삭제
    await document.deleteOne();
    return true;
  } catch (error) {
    throw error;
  }
};

// RAG 검색 (청크 기반 의미 검색)
export const searchDocuments = async ({ query, category, limit }) => {
  try {
    // 1. 청크 단위로 벡터 검색 수행
    const searchResults = await embeddingService.searchSimilar({
      text: query,
      limit: limit * 3, // 더 많은 청크를 검색하여 문서별로 집계
      filter: {
        'metadata.isChunk': true, // 청크만 검색
      },
    });

    if (!searchResults || searchResults.length === 0) {
      // 벡터 검색 결과가 없으면 텍스트 기반 폴백
      return await fallbackTextSearch({ query, category, limit });
    }

    // 2. 청크 결과를 문서별로 그룹화하고 점수 계산
    const documentScores = new Map();

    for (const result of searchResults) {
      const docId = result.metadata?.documentId;
      if (!docId || !mongoose.Types.ObjectId.isValid(docId)) continue;

      if (!documentScores.has(docId)) {
        documentScores.set(docId, {
          documentId: docId,
          chunks: [],
          maxScore: 0,
          avgScore: 0,
          totalScore: 0,
        });
      }

      const docScore = documentScores.get(docId);
      docScore.chunks.push({
        chunkIndex: result.metadata.chunkIndex,
        score: result.score,
        distance: result.distance,
        content: result.content,
      });

      // 점수 계산 (낮은 거리 = 높은 유사도)
      const similarity = result.distance
        ? 1 / (1 + result.distance)
        : result.score;
      docScore.totalScore += similarity;
      docScore.maxScore = Math.max(docScore.maxScore, similarity);
    }

    // 평균 점수 계산
    documentScores.forEach((docScore) => {
      docScore.avgScore = docScore.totalScore / docScore.chunks.length;
    });

    // 3. 점수가 높은 순으로 정렬하고 상위 문서 선택
    const topDocumentEntries = Array.from(documentScores.entries())
      .sort((a, b) => b[1].maxScore - a[1].maxScore)
      .slice(0, limit);

    if (topDocumentEntries.length === 0) {
      return [];
    }

    // 4. 문서 조회
    const topDocIds = topDocumentEntries.map(([docId]) => docId);
    const filter = {
      _id: { $in: topDocIds },
    };

    if (category) {
      filter.category = category;
    }

    const documents = await Rag.find(filter).select('-chunks');
    const documentsMap = new Map(
      documents.map((doc) => [doc._id.toString(), doc])
    );

    // 5. 결과 포맷팅 (관련 청크 포함)
    const results = topDocumentEntries
      .map(([docId, scoreInfo]) => {
        const document = documentsMap.get(docId);
        if (!document) return null;

        // 가장 관련성 높은 청크 3개 선택
        const topChunks = scoreInfo.chunks
          .sort((a, b) => b.score - a.score)
          .slice(0, 3);

        return {
          document,
          // relevantChunks: topChunks,
          score: scoreInfo.maxScore,
          avgScore: scoreInfo.avgScore,
          matchedChunksCount: scoreInfo.chunks.length,
        };
      })
      .filter((result) => result !== null);

    return results;
  } catch (error) {
    console.error('청크 기반 검색 실패:', error);
    // 오류 발생 시 텍스트 기반 폴백
    return await fallbackTextSearch({ query, category, limit });
  }
};

// 텍스트 기반 폴백 검색
async function fallbackTextSearch({ query, category, limit }) {
  try {
    const filter = {
      $text: { $search: query },
    };

    if (category) {
      filter.category = category;
    }

    const documents = await Rag.find(filter)
      .select({ score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } })
      .limit(limit);

    return documents.map((doc) => ({
      document: doc,
      relevantChunks: [],
      score: doc.score || 0,
      avgScore: doc.score || 0,
      matchedChunksCount: 0,
    }));
  } catch (error) {
    console.error('텍스트 검색도 실패:', error);
    return [];
  }
}
