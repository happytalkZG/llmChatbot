import { DataType, MetricType } from '@zilliz/milvus2-sdk-node';
import milvusConnection from '../config/milvus.js';
import embeddingService from '../services/embeddingService.js';

/**
 * 텍스트를 벡터로 변환하는 함수
 * @param {string} text - 변환할 텍스트
 * @param {string} model - 사용할 임베딩 모델
 * @returns {Promise<number[]>} 벡터 배열
 */
async function textToVector(
  text,
  model = process.env.VECTOR_EMBEDDING_MODEL || 'multilingual-e5-small'
) {
  try {
    // 임베딩 서비스가 초기화되지 않았으면 초기화
    if (!embeddingService.isInitialized) {
      await embeddingService.initialize();
    }

    // 텍스트를 벡터로 변환
    const vector = await embeddingService.embed(text);
    return vector;
  } catch (error) {
    console.error('텍스트 벡터 변환 실패:', error);
    throw error; // 랜덤 벡터 대신 에러 전파
  }
}

/**
 * 유사한 텍스트 검색 함수
 * @param {string} query - 검색 쿼리
 * @param {Object} options - 검색 옵션
 * @returns {Promise<Array>} 검색 결과
 */
async function searchSimilar(query, options = {}) {
  const {
    limit = 10,
    collectionName = process.env.VECTOR_COLLECTION_NAME || 'embeddings',
    filters = {},
    model = process.env.VECTOR_EMBEDDING_MODEL || 'multilingual-e5-small',
  } = options;

  try {
    // 쿼리를 벡터로 변환
    const queryVector = await textToVector(query, model);

    if (!milvusConnection.isConnected) {
      console.warn(
        '⚠️  Milvus가 연결되지 않았습니다. MongoDB에서만 검색합니다.'
      );

      // Milvus 없이 MongoDB에서만 검색 (텍스트 검색)
      // const embeddings = await Embedding.find({
      //   content: { $regex: query, $options: 'i' },
      //   ...filters,
      // })
      //   .limit(limit)
      //   .sort('-embeddedAt');

      // return embeddings.map((e) => ({
      //   id: e._id,
      //   content: e.content,
      //   sourceId: e.sourceId,
      //   sourceType: e.sourceType,
      //   metadata: e.metadata,
      //   score: 0, // 텍스트 검색이므로 점수 없음
      // }));
    }

    const params =
      process.env.VECTOR_INDEX_TYPE === 'HNSW'
        ? {
            ef: 64,
          }
        : {
            nprobe: 10,
          };

    // Milvus에서 벡터 검색
    const searchParams = {
      anns_field: 'embedding',
      limit: limit,
      metric_type: MetricType.COSINE,
      search_params: params,
      output_fields: ['id', 'content', 'sourceId', 'sourceType', 'metadata'],
    };

    const searchResult = await milvusConnection.search(
      collectionName,
      [queryVector],
      searchParams
    );

    if (!searchResult.results || searchResult.results.length === 0) {
      return [];
    }

    // 결과 포맷팅
    const results = [];
    for (let i = 0; i < searchResult.results.length; i++) {
      const result = searchResult.results[i];
      const score = searchResult.scores[i];
    }

    // 필터 적용
    let filteredResults = results;
    if (filters.sourceType) {
      filteredResults = filteredResults.filter(
        (r) => r.sourceType === filters.sourceType
      );
    }
    if (filters.roomId) {
      filteredResults = filteredResults.filter(
        (r) => r.metadata.roomId?.toString() === filters.roomId
      );
    }

    return filteredResults;
  } catch (error) {
    console.error('유사 검색 실패:', error);
    throw error;
  }
}

/**
 * 컬렉션 초기화 함수
 * @param {string} collectionName - 컬렉션 이름
 * @param {number} dimension - 벡터 차원
 */
async function initializeCollection(
  collectionName = process.env.VECTOR_COLLECTION_NAME || 'embeddings',
  dimension = parseInt(process.env.VECTOR_DIMENSION) || 384
) {
  if (!milvusConnection.isConnected) {
    console.warn('⚠️  Milvus가 연결되지 않았습니다.');
    return false;
  }

  try {
    // 컬렉션 존재 확인
    const hasCollection = await milvusConnection.client.hasCollection({
      collection_name: collectionName,
    });

    if (!hasCollection.value) {
      // 컬렉션 스키마 정의
      const schema = {
        fields: [
          {
            name: 'id',
            data_type: DataType.VarChar, // VarChar
            is_primary_key: true,
            max_length: 100,
          },
          {
            name: 'embedding',
            data_type: DataType.FloatVector, // FloatVector
            dim: dimension,
          },
          {
            name: 'content',
            data_type: DataType.VarChar, // VarChar
            max_length: 5000,
          },
          {
            name: 'source_id',
            data_type: DataType.VarChar, // VarChar
            max_length: 100,
          },
          {
            name: 'source_type',
            data_type: DataType.VarChar, // VarChar
            max_length: 50,
          },
          {
            name: 'metadata',
            data_type: DataType.JSON, // VarChar (JSON string)
          },
        ],
        enable_dynamic_field: false,
      };

      // 컬렉션 생성
      await milvusConnection.createCollection(collectionName, schema);

      // 인덱스 생성

      const params =
        process.env.VECTOR_INDEX_TYPE === 'HNSW'
          ? {
              M: 16,
              efConstruction: 200,
            }
          : {
              nlist: 128,
            };

      await milvusConnection.createIndex(collectionName, 'embedding', {
        index_type: process.env.VACTOR_INDEX_TYPE,
        metric_type: MetricType.COSINE,
        params,
      });

      // 컬렉션 로드
      await milvusConnection.loadCollection(collectionName);

      console.log(`✅ 컬렉션 '${collectionName}' 초기화 완료`);
      return true;
    } else {
      console.log(`컬렉션 '${collectionName}'이(가) 이미 존재합니다`);

      // 컬렉션 로드 확인
      await milvusConnection.loadCollection(collectionName);
      return true;
    }
  } catch (error) {
    console.error('컬렉션 초기화 실패:', error);
    return false;
  }
}

export { textToVector, searchSimilar, initializeCollection };
