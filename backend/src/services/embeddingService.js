import { MetricType } from '@zilliz/milvus2-sdk-node';
import milvusConnection from '../config/milvus.js';
import { Types } from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

class EmbeddingService {
  constructor() {
    this.extractor = null;
    this.modelName = `Xenova/${
      process.env.VECTOR_EMBEDDING_MODEL || 'multilingual-e5-small'
    }`;
    this.dimension = parseInt(process.env.VECTOR_DIMENSION) || 384;
    this.isInitialized = false;
    this.pipeline = null; // pipeline 함수 저장
  }

  /**
   * 임베딩 모델 초기화
   */
  async initialize() {
    try {
      console.log('🔄 임베딩 모델 로딩 중...');
      console.log(`📊 모델 이름: ${this.modelName}`);
      console.log(`📏 설정된 차원: ${this.dimension}`);

      // ES Module 로더 사용
      const { createPipeline } = await import('./embeddingLoader.mjs');

      this.extractor = await createPipeline(this.modelName, {
        // 모델 캐시 설정
        cache_dir: './.cache/models',
        // 진행 상황 콜백
        progress_callback: (progress) => {
          if (progress.status === 'download') {
            console.log('progress', progress);
            console.log(
              `📥 모델 다운로드 중: ${progress.file} (${Math.round(
                progress.progress
              )}%)`
            );
          }
        },
      });

      this.isInitialized = true;

      // 테스트 임베딩
      await this.testEmbedding();
    } catch (error) {
      console.error('❌ 임베딩 모델 초기화 실패:', error);
      this.isInitialized = false;
      throw error;
    }
  }

  /**
   * 텍스트를 임베딩 벡터로 변환
   * @param {string} text - 임베딩할 텍스트
   * @param {Object} options - 임베딩 옵션
   * @returns {Promise<number[]>} 임베딩 벡터
   */
  async embed(text, options = {}) {
    if (!this.isInitialized) {
      throw new Error('임베딩 모델이 초기화되지 않았습니다');
    }

    try {
      const embeddingOptions = {
        pooling: options.pooling || 'mean', // none | mean | cls
        normalize: options.normalize !== false, // 기본값: true (정규화)
        quantize: options.quantize || false,
        precision: options.precision || 'float32', // binary | ubinary | float32
      };
      // 텍스트 전처리
      const processedText = this.preprocessText(text);
      // 임베딩 생성
      const result = await this.extractor(processedText, embeddingOptions);

      // Float32Array를 일반 배열로 변환
      const embedding = Array.from(result.data);

      // 차원 확인
      if (embedding.length !== this.dimension) {
        console.warn(
          `⚠️  예상 차원(${this.dimension})과 실제 차원(${embedding.length})이 다릅니다`
        );
      }

      return embedding;
    } catch (error) {
      console.error('임베딩 생성 실패:', error);
      throw error;
    }
  }

  /**
   * 여러 텍스트를 배치로 임베딩
   * @param {string[]} texts - 임베딩할 텍스트 배열
   * @param {Object} options - 임베딩 옵션
   * @returns {Promise<number[][]>} 임베딩 벡터 배열
   */
  async embedBatch(texts, options = {}) {
    if (!this.isInitialized) {
      throw new Error('임베딩 모델이 초기화되지 않았습니다');
    }

    try {
      const embeddings = [];

      // 배치 처리 (메모리 효율성을 위해 개별 처리)
      for (const text of texts) {
        const embedding = await this.embed(text, options);
        embeddings.push(embedding);
      }

      return embeddings;
    } catch (error) {
      console.error('배치 임베딩 생성 실패:', error);
      throw error;
    }
  }

  /**
   * 텍스트 전처리
   * @param {string} text - 원본 텍스트
   * @returns {string} 전처리된 텍스트
   */
  preprocessText(text) {
    // 빈 문자열 처리
    if (!text || text.trim().length === 0) {
      return '[EMPTY]';
    }

    // 텍스트 정리
    let processed = text
      .trim()
      .replace(/\s+/g, ' ') // 연속된 공백을 하나로
      .substring(0, 512); // 최대 길이 제한 (토큰 제한 고려)

    // multilingual-e5-small 모델은 "query: " 프리픽스를 권장
    if (text.length < 100) {
      // 짧은 쿼리인 경우
      processed = `query: ${processed}`;
    }

    return processed;
  }

  /**
   * 임베딩 모델 테스트
   */
  async testEmbedding() {
    try {
      const testTexts = ['안녕하세요', 'Hello world', '임베딩 테스트입니다'];

      console.log('🧪 임베딩 모델 테스트 중...');
      console.log(`📊 사용 중인 모델: ${this.modelName}`);
      console.log(`📏 예상 차원: ${this.dimension}`);

      for (const text of testTexts) {
        const embedding = await this.embed(text);
        console.log(`✅ "${text}" → ${embedding.length}차원 벡터`);

        if (embedding.length !== this.dimension) {
          console.error(
            `❌ 차원 불일치! 예상: ${this.dimension}, 실제: ${embedding.length}`
          );
        }
      }

      console.log('✅ 임베딩 모델 테스트 완료');
    } catch (error) {
      console.error('❌ 임베딩 모델 테스트 실패:', error);
      throw error;
    }
  }

  /**
   * 두 벡터 간의 코사인 유사도 계산
   * @param {number[]} vec1 - 첫 번째 벡터
   * @param {number[]} vec2 - 두 번째 벡터
   * @returns {number} 코사인 유사도 (-1 ~ 1)
   */
  cosineSimilarity(vec1, vec2) {
    if (vec1.length !== vec2.length) {
      throw new Error('벡터 차원이 일치하지 않습니다');
    }

    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < vec1.length; i++) {
      dotProduct += vec1[i] * vec2[i];
      norm1 += vec1[i] * vec1[i];
      norm2 += vec2[i] * vec2[i];
    }

    norm1 = Math.sqrt(norm1);
    norm2 = Math.sqrt(norm2);

    if (norm1 === 0 || norm2 === 0) {
      return 0;
    }

    return dotProduct / (norm1 * norm2);
  }

  /**
   * COSINE 거리 계산
   * @param {number[]} vec1 - 첫 번째 벡터
   * @param {number[]} vec2 - 두 번째 벡터
   * @returns {number} COSINE 거리 (0-2 범위)
   */
  l2Distance(vec1, vec2) {
    if (vec1.length !== vec2.length) {
      throw new Error('벡터 차원이 일치하지 않습니다');
    }

    let sum = 0;
    for (let i = 0; i < vec1.length; i++) {
      const diff = vec1[i] - vec2[i];
      sum += diff * diff;
    }

    return Math.sqrt(sum);
  }

  /**
   * 모델 정보 반환
   */
  getModelInfo() {
    return {
      modelName: this.modelName,
      dimension: this.dimension,
      isInitialized: this.isInitialized,
    };
  }

  /**
   * 모델 언로드
   */
  async unload() {
    if (this.extractor) {
      // Transformers.js는 명시적인 언로드를 지원하지 않음
      // 가비지 컬렉션에 의존
      this.extractor = null;
      this.isInitialized = false;
      console.log('✅ 임베딩 모델 언로드됨');
    }
  }

  /**
   * 임베딩 생성 및 저장
   * @param {Object} params - 임베딩 생성 파라미터
   * @returns {Promise<Object>} 생성된 임베딩 정보
   */
  async createEmbedding(params) {
    const { content, metadata = {} } = params;

    try {
      // 임베딩 서비스 초기화 확인
      if (!this.isInitialized) {
        await this.initialize();
      }

      // 텍스트를 벡터로 변환
      const vector = await this.embed(content);

      // 벡터를 저장하고 ID 반환 (실제 구현에서는 Milvus나 DB에 저장)
      // 여기서는 간단히 임시 ID 반환
      const embeddingId = new Types.ObjectId().toString();

      console.log(`임베딩 생성됨: ${embeddingId} (${vector.length}차원)`);

      const data = {
        ...params,
        id: embeddingId,
        embedding: vector,
      };

      const result = await milvusConnection.insert(
        process.env.VECTOR_COLLECTION_NAME,
        [data]
      );

      return {
        id: embeddingId,
        dimension: vector.length,
        metadata,
      };
    } catch (error) {
      console.error('임베딩 생성 실패:', error);
      throw error;
    }
  }

  /**
   * 임베딩 업데이트
   * @param {string} embeddingId - 업데이트할 임베딩 ID
   * @param {Object} params - 업데이트 파라미터
   * @returns {Promise<Object>} 업데이트된 임베딩 정보
   */
  async updateEmbedding(embeddingId, params) {
    const { text, metadata = {} } = params;

    try {
      // 임베딩 서비스 초기화 확인
      if (!this.isInitialized) {
        await this.initialize();
      }

      // 텍스트를 벡터로 변환
      const vector = await this.embed(text);

      // TODO: 실제로는 여기서 Milvus나 DB에서 업데이트해야 함
      console.log(`임베딩 업데이트됨: ${embeddingId} (${vector.length}차원)`);

      return {
        id: embeddingId,
        dimension: vector.length,
        metadata,
      };
    } catch (error) {
      console.error('임베딩 업데이트 실패:', error);
      throw error;
    }
  }

  /**
   * 임베딩 삭제
   * @param {string} embeddingId - 삭제할 임베딩 ID
   * @returns {Promise<boolean>} 삭제 성공 여부
   */
  async deleteEmbedding(obj) {
    try {
      await milvusConnection.delete(obj.collection_name, obj);

      return true;
    } catch (error) {
      console.error('임베딩 삭제 실패:', error);
      throw error;
    }
  }

  /**
   * 유사도 검색
   * @param {Object} params - 검색 파라미터
   * @returns {Promise<Array>} 검색 결과
   */
  async searchSimilar(params) {
    const { text, limit = 10, filter = {} } = params;

    console.log({ text, params });

    try {
      // 임베딩 서비스 초기화 확인
      if (!this.isInitialized) {
        await this.initialize();
      }

      // 쿼리 텍스트를 벡터로 변환
      const queryVector = await this.embed(text);

      const collectionName = process.env.VECTOR_COLLECTION_NAME;

      // 컬렉션 정보 확인하여 실제 필드 확인
      const collectionInfo = await milvusConnection.describeCollection(
        collectionName
      );

      const fields = collectionInfo.schema.fields;
      // 실제 존재하는 필드만 output_fields에 포함
      const availableFields = fields.map((f) => f.name);
      const requestedFields = [
        'id',
        'content',
        'sourceId',
        'sourceType',
        'metadata',
      ];
      const outputFields = requestedFields.filter((field) =>
        availableFields.includes(field)
      );
      const params =
        process.env.VECTOR_INDEX_TYPE === 'HNSW'
          ? {
              ef: 64,
            }
          : {
              nprobe: 10,
            };
      // Milvus 검색 파라미터
      const searchParams = {
        anns_field: 'embedding',
        limit: limit,
        metric_type: MetricType.COSINE,
        search_params: params,
        output_fields: outputFields, // 실제 존재하는 필드만 요청
      };

      // 검색 실행
      const searchResult = await milvusConnection.search(
        collectionName,
        queryVector,
        searchParams
      );

      console.log('Milvus 검색 결과:', JSON.stringify(searchResult, null, 2));

      if (!searchResult || !searchResult.results) {
        return [];
      }

      // 결과 포맷팅 - Milvus SDK 응답 구조에 맞게 수정
      const results = [];

      // searchResult.results가 배열의 배열인 경우 (벡터별 결과)
      const searchResults = searchResult.results || [];

      for (let i = 0; i < searchResults.length; i++) {
        const hit = searchResults[i];

        // Milvus 2.5.x에서 COSINE 메트릭 사용 시:
        // - hit.distance는 실제로 유사도 값 (0~1, 높을수록 유사)
        // - 실제 COSINE 거리 = 1 - 유사도
        const similarity = hit.distance || hit.score || 0;
        const actualDistance = 1 - similarity;

        // 유사도가 너무 낮은 경우 필터링 (유사도 0.5 미만)
        if (similarity < 0.5) {
          continue;
        }

        // 필드 추출 (존재하는 필드만)
        const result = {
          id: hit.id,
          similarity: similarity, // 유사도 (0~1)
          distance: actualDistance, // 실제 COSINE 거리 (0~2)
          score: similarity, // 호환성을 위해 score도 유지
        };

        // 동적으로 필드 추가
        outputFields.forEach((field) => {
          if (field !== 'id' && hit[field] !== undefined) {
            result[field] = hit[field];
          }
        });

        // metadata가 문자열인 경우 파싱 시도
        if (result.metadata && typeof result.metadata === 'string') {
          try {
            result.metadata = JSON.parse(result.metadata);
          } catch (e) {
            console.warn('metadata 파싱 실패:', e);
          }
        }

        results.push(result);
      }

      // 유사도 기준으로 정렬 (높을수록 유사)
      results.sort((a, b) => b.similarity - a.similarity);

      console.log(`유사도 검색 완료: ${results.length}개 결과`);
      return results;
    } catch (error) {
      console.error('유사도 검색 실패:', error);
      throw error;
    }
  }
}

// 싱글톤 인스턴스 생성
const embeddingService = new EmbeddingService();

export default embeddingService;
