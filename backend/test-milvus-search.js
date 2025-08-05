import embeddingService from './src/services/embeddingService.js';
import milvusConnection from './src/config/milvus.js';
import { MetricType, DataType } from '@zilliz/milvus2-sdk-node';

async function testMilvusSearch() {
  try {
    console.log('=== Milvus 검색 테스트 ===\n');

    // 1. 서비스 초기화
    await milvusConnection.connect();
    if (!embeddingService.isInitialized) {
      await embeddingService.initialize();
    }

    // 2. 테스트용 컬렉션 생성
    const testCollectionName = 'test_similarity_collection';
    
    // 기존 컬렉션 삭제 (있다면)
    try {
      await milvusConnection.dropCollection(testCollectionName);
      console.log('기존 테스트 컬렉션 삭제됨');
    } catch (e) {
      // 컬렉션이 없으면 무시
    }

    // 컬렉션 스키마 정의
    const schema = {
      fields: [
        {
          name: 'id',
          data_type: DataType.VarChar,
          is_primary_key: true,
          max_length: 100,
        },
        {
          name: 'embedding',
          data_type: DataType.FloatVector,
          dim: 384,
        },
        {
          name: 'content',
          data_type: DataType.VarChar,
          max_length: 5000,
        },
        {
          name: 'category',
          data_type: DataType.VarChar,
          max_length: 50,
        },
      ],
      enable_dynamic_field: false,
    };

    await milvusConnection.createCollection(testCollectionName, schema);
    
    // 인덱스 생성
    await milvusConnection.createIndex(testCollectionName, 'embedding', {
      index_type: 'IVF_FLAT',
      metric_type: MetricType.COSINE,
      params: { nlist: 128 },
    });

    // 컬렉션 로드
    await milvusConnection.loadCollection(testCollectionName);

    // 3. 테스트 데이터 준비
    const testData = [
      { id: '1', content: '안녕하세요', category: 'greeting' },
      { id: '2', content: '안녕하십니까', category: 'greeting' },
      { id: '3', content: '반갑습니다', category: 'greeting' },
      { id: '4', content: 'Hello', category: 'greeting' },
      { id: '5', content: '오늘 날씨가 좋네요', category: 'weather' },
      { id: '6', content: '비가 오고 있어요', category: 'weather' },
      { id: '7', content: '프로그래밍은 재미있어요', category: 'tech' },
      { id: '8', content: '코딩을 배우고 있습니다', category: 'tech' },
      { id: '9', content: '저녁 메뉴는 피자입니다', category: 'food' },
      { id: '10', content: '커피 한잔 하실래요?', category: 'food' },
    ];

    // 4. 임베딩 생성 및 삽입
    console.log('📝 데이터 임베딩 및 삽입 중...');
    const insertData = [];
    
    for (const item of testData) {
      const embedding = await embeddingService.embed(item.content);
      insertData.push({
        id: item.id,
        embedding: embedding,
        content: item.content,
        category: item.category,
      });
      console.log(`✅ "${item.content}" 임베딩 생성됨`);
    }

    await milvusConnection.insert(testCollectionName, insertData);
    console.log(`\n✅ ${insertData.length}개 데이터 삽입 완료\n`);

    // 5. 검색 테스트
    const searchQueries = [
      '안녕',
      '날씨',
      '프로그래밍',
      '음식',
      'Hi there',
      '완전히 다른 주제입니다'
    ];

    for (const query of searchQueries) {
      console.log(`\n🔍 검색: "${query}"`);
      
      // 쿼리 임베딩 생성
      const queryEmbedding = await embeddingService.embed(query);
      
      // Milvus 검색
      const searchParams = {
        anns_field: 'embedding',
        limit: 5,
        metric_type: MetricType.COSINE,
        output_fields: ['id', 'content', 'category'],
      };

      const searchResult = await milvusConnection.search(
        testCollectionName,
        [queryEmbedding],
        searchParams
      );

      console.log('검색 결과 구조:', JSON.stringify(searchResult, null, 2));

      if (searchResult && searchResult.results && searchResult.results.length > 0) {
        console.log('\n결과:');
        
        for (const result of searchResult.results) {
          // result 구조 확인
          console.log(`  ID: ${result.id}`);
          console.log(`  내용: ${result.content}`);
          console.log(`  카테고리: ${result.category}`);
          console.log(`  거리: ${result.distance?.toFixed(4) || 'N/A'}`);
          console.log(`  점수: ${result.score?.toFixed(4) || 'N/A'}`);
          
          // 코사인 유사도 계산 (거리가 있다면)
          if (result.distance !== undefined) {
            const similarity = 1 - result.distance;
            console.log(`  유사도: ${similarity.toFixed(4)} (${(similarity * 100).toFixed(1)}%)`);
          }
          console.log('  ---');
        }
      } else {
        console.log('결과 없음');
      }
    }

    // 6. 상세 분석
    console.log('\n\n📊 상세 유사도 분석:');
    
    // 특정 쿼리에 대한 모든 데이터의 유사도 계산
    const detailQuery = '안녕하세요';
    const detailQueryEmbedding = await embeddingService.embed(detailQuery);
    
    console.log(`\n"${detailQuery}"에 대한 모든 데이터의 유사도:`);
    
    // 모든 데이터 조회
    const allData = await milvusConnection.query(testCollectionName, '', ['id', 'content', 'category']);
    
    for (const item of insertData) {
      const similarity = embeddingService.cosineSimilarity(detailQueryEmbedding, item.embedding);
      const distance = 1 - similarity;
      console.log(`  "${item.content}" (${item.category})`);
      console.log(`    코사인 유사도: ${similarity.toFixed(4)}`);
      console.log(`    COSINE 거리: ${distance.toFixed(4)}`);
    }

    // 7. 문제 진단
    console.log('\n\n🔍 진단 결과:');
    console.log('1. Milvus 검색 결과의 distance 필드를 확인하세요');
    console.log('2. COSINE 메트릭에서 distance = 1 - cosine_similarity');
    console.log('3. 낮은 distance 값이 높은 유사도를 의미합니다');
    console.log('4. 검색 결과가 distance 순으로 정렬되어 있는지 확인하세요');

    // 컬렉션 삭제
    await milvusConnection.dropCollection(testCollectionName);
    console.log('\n✅ 테스트 컬렉션 정리 완료');

  } catch (error) {
    console.error('❌ 테스트 실패:', error);
    console.error('에러 상세:', error.stack);
  } finally {
    await milvusConnection.disconnect();
    process.exit(0);
  }
}

// 테스트 실행
testMilvusSearch();