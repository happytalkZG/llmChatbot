import { DataType, MetricType, MilvusClient } from '@zilliz/milvus2-sdk-node';

class MilvusConnection {
  constructor() {
    this.client = null;
    this.isConnected = false;
  }

  async connect() {
    try {
      // Milvus 연결 설정
      const milvusAddress = process.env.MILVUS_ADDRESS || 'localhost:19530';
      const [host, port] = milvusAddress.split(':');

      this.client = new MilvusClient({
        address: milvusAddress,
        username: process.env.MILVUS_USERNAME || '',
        password: process.env.MILVUS_PASSWORD || '',
        ssl: process.env.MILVUS_USE_SSL === 'true',
        timeout: 60000, // 60초 타임아웃
      });

      // 연결 테스트
      const checkHealth = await this.client.checkHealth();

      if (checkHealth.isHealthy) {
        this.isConnected = true;
        console.log('✅ Milvus 연결 성공');
        console.log(`📍 연결됨: ${host}:${port}`);

        // 버전 정보 출력
        const version = await this.client.getVersion();
        console.log(`📌 Milvus 버전: ${version.version}`);
      } else {
        throw new Error('Milvus 서버가 건강하지 않습니다');
      }
    } catch (error) {
      console.error('❌ Milvus 연결 실패:', error.message);
      this.isConnected = false;
      // Milvus 연결 실패해도 서버는 계속 실행되도록 함
      console.warn('⚠️  Milvus 없이 서버 실행 중...');
    }
  }

  async disconnect() {
    try {
      if (this.client && this.isConnected) {
        // Milvus SDK는 명시적인 disconnect 메서드를 제공하지 않음
        this.client = null;
        this.isConnected = false;
        console.log('Milvus 연결 종료됨');
      }
    } catch (error) {
      console.error('Milvus 연결 종료 중 오류:', error);
    }
  }

  // 컬렉션 생성
  async createCollection(collectionName, schema) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      // 컬렉션이 이미 존재하는지 확인
      const hasCollection = await this.client.hasCollection({
        collection_name: collectionName,
      });

      if (hasCollection.value) {
        console.log(`컬렉션 '${collectionName}'이(가) 이미 존재합니다`);
        return false;
      }

      // 컬렉션 생성
      const createRes = await this.client.createCollection({
        dimension: parseInt(process.env.VECTOR_DIMENSION) || 384,
        metric_type: 'FLOAT_VECTOR',
        collection_name: collectionName,
        fields: schema.fields,
        enable_dynamic_field: schema.enable_dynamic_field || false,
      });

      console.log(`✅ 컬렉션 '${collectionName}' 생성됨`);
      return createRes;
    } catch (error) {
      console.error('컬렉션 생성 실패:', error);
      throw error;
    }
  }

  // 컬렉션 삭제
  async dropCollection(collectionName) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const dropRes = await this.client.dropCollection({
        collection_name: collectionName,
      });
      console.log(`✅ 컬렉션 '${collectionName}' 삭제됨`);
      return dropRes;
    } catch (error) {
      console.error('컬렉션 삭제 실패:', error);
      throw error;
    }
  }

  // 인덱스 생성
  async createIndex(collectionName, fieldName, indexParams) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const params =
        process.env.VECTOR_INDEX_TYPE === 'HNSW'
          ? {
              M: 16,
              efConstruction: 200,
            }
          : {
              nlist: 128,
            };

      const createIndexRes = await this.client.createIndex({
        collection_name: collectionName,
        field_name: fieldName,
        index_type: indexParams.index_type || 'IVF_FLAT',
        metric_type: indexParams.metric_type || MetricType.COSINE,
        params: indexParams.params || params,
      });

      console.log(`✅ 인덱스 생성됨: ${collectionName}.${fieldName}`);
      return createIndexRes;
    } catch (error) {
      console.error('인덱스 생성 실패:', error);
      throw error;
    }
  }

  // 컬렉션 로드
  async loadCollection(collectionName) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const loadRes = await this.client.loadCollection({
        collection_name: collectionName,
      });
      console.log(`✅ 컬렉션 '${collectionName}' 로드됨`);
      return loadRes;
    } catch (error) {
      console.error('컬렉션 로드 실패:', error);
      throw error;
    }
  }

  // 데이터 삽입
  async insert(collectionName, data) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const insertRes = await this.client.insert({
        collection_name: collectionName,
        data: data,
      });
      console.log(`✅ ${data.length}개 데이터 삽입됨`);
      return insertRes;
    } catch (error) {
      console.error('데이터 삽입 실패:', error);
      throw error;
    }
  }

  // 벡터 검색
  async search(collectionName, vectors, params = {}) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      // 컬렉션 정보를 먼저 확인
      const collectionInfo = await this.describeCollection(collectionName);
      const availableFields = collectionInfo.schema.fields.map((f) => f.name);

      // 요청된 output_fields가 실제로 존재하는지 확인
      let validOutputFields = [];
      if (params.output_fields && params.output_fields.length > 0) {
        validOutputFields = params.output_fields.filter((field) => {
          const exists = availableFields.includes(field);
          if (!exists) {
            console.warn(
              `필드 '${field}'는 컬렉션에 존재하지 않습니다. 무시됩니다.`
            );
          }
          return exists;
        });
      }

      const queryParams =
        process.env.VECTOR_INDEX_TYPE === 'HNSW'
          ? {
              ef: 64,
            }
          : {
              nprobe: 10,
            };

      const searchParams = {
        collection_name: collectionName,
        data: vectors,
        vector_type: params.vector_type || DataType.FloatVector,
        anns_field: params.anns_field || 'embedding',
        limit: params.limit || 10,
        metric_type: params.metric_type || MetricType.COSINE,
        output_fields: params.output_fields || [],
        params: queryParams,
      };

      // 유효한 output_fields가 있을 때만 추가
      if (validOutputFields.length > 0) {
        searchParams.output_fields = validOutputFields;
      }

      console.log('검색 파라미터:', {
        ...searchParams,
        data: `[${vectors.length} vectors]`,
      });

      const searchRes = await this.client.search(searchParams);
      return searchRes;
    } catch (error) {
      console.error('벡터 검색 실패:', error);
      console.error('검색 파라미터:', {
        collection_name: collectionName,
        vector_count: vectors.length,
        output_fields: params.output_fields,
      });
      throw error;
    }
  }

  // 쿼리 실행
  async query(collectionName, filter, outputFields = []) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const queryRes = await this.client.query({
        collection_name: collectionName,
        filter: filter,
        output_fields: outputFields,
        limit: 1000, // 기본 제한
      });
      return queryRes;
    } catch (error) {
      console.error('쿼리 실패:', error);
      throw error;
    }
  }

  // 데이터 삭제
  async delete(collectionName, filter) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const deleteRes = await this.client.delete({
        ...filter,
        collection_name: collectionName,
      });

      console.log(`✅ 데이터 삭제됨`, {
        ...filter,
        collection_name: collectionName,
      });
      return deleteRes;
    } catch (error) {
      console.error('데이터 삭제 실패:', error);
      throw error;
    }
  }

  // 컬렉션 정보 조회
  async describeCollection(collectionName) {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const descRes = await this.client.describeCollection({
        collection_name: collectionName,
      });
      return descRes;
    } catch (error) {
      console.error('컬렉션 정보 조회 실패:', error);
      throw error;
    }
  }

  // 모든 컬렉션 목록 조회
  async listCollections() {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }

    try {
      const listRes = await this.client.listCollections();
      return listRes;
    } catch (error) {
      console.error('컬렉션 목록 조회 실패:', error);
      throw error;
    }
  }

  getClient() {
    if (!this.isConnected) {
      throw new Error('Milvus가 연결되지 않았습니다');
    }
    return this.client;
  }
}

export default new MilvusConnection();
