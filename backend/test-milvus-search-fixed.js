import embeddingService from './src/services/embeddingService.js';
import milvusConnection from './src/config/milvus.js';
import { MetricType, DataType } from '@zilliz/milvus2-sdk-node';

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function testMilvusSearchFixed() {
  try {
    console.log('=== Milvus 검색 테스트 (수정버전) ===\n');

    // 1. 서비스 초기화
    await milvusConnection.connect();
    if (!embeddingService.isInitialized) {
      await embeddingService.initialize();
    }

    // 2. 테스트용 컬렉션 생성
    const testCollectionName = 'test_similarity_fixed';
    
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
    console.log('✅ 컬렉션 생성 완료');

    // 3. 테스트 데이터 준비 및 삽입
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

    console.log('\n📝 데이터 임베딩 및 삽입 중...');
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

    const insertResult = await milvusConnection.insert(testCollectionName, insertData);
    console.log(`\n✅ ${insertData.length}개 데이터 삽입 완료`);
    console.log('삽입 결과:', insertResult);

    // 4. 인덱스 생성 (데이터 삽입 후)
    console.log('\n🔧 인덱스 생성 중...');
    await milvusConnection.createIndex(testCollectionName, 'embedding', {
      index_type: 'IVF_FLAT',
      metric_type: MetricType.COSINE,
      params: { nlist: 128 },
    });
    console.log('✅ 인덱스 생성 완료');

    // 5. 컬렉션 로드
    console.log('\n📥 컬렉션 로드 중...');
    await milvusConnection.loadCollection(testCollectionName);
    console.log('✅ 컬렉션 로드 완료');

    // 인덱스 빌드 대기
    console.log('\n⏳ 인덱스 빌드 대기 중 (3초)...');
    await sleep(3000);

    // 6. 컬렉션 정보 확인
    const collectionInfo = await milvusConnection.describeCollection(testCollectionName);
    console.log('\n📊 컬렉션 정보:');
    console.log(`  이름: ${collectionInfo.collection_name}`);
    console.log(`  필드 수: ${collectionInfo.schema.fields.length}`);
    console.log(`  로드 상태: ${collectionInfo.loaded ? '로드됨' : '로드 안됨'}`);

    // 데이터 수 확인
    const queryResult = await milvusConnection.query(testCollectionName, '', ['id']);
    console.log(`  저장된 데이터 수: ${queryResult.data?.length || 0}`);

    // 7. 검색 테스트
    const searchQueries = [
      '안녕',
      '날씨',
      '프로그래밍',
      '음식',
      'Hi there',
      '완전히 다른 주제입니다'
    ];

    for (const query of searchQueries) {
      console.log(`\n\n🔍 검색: "${query}"`);
      
      // 쿼리 임베딩 생성
      const queryEmbedding = await embeddingService.embed(query);
      
      // Milvus 검색 - 수정된 파라미터
      const searchParams = {
        anns_field: 'embedding',
        limit: 5,
        metric_type: MetricType.COSINE,
        output_fields: ['id', 'content', 'category'],
        params: { nprobe: 128 }  // nlist와 동일하게 설정
      };

      console.log('검색 파라미터:', {
        ...searchParams,
        data: `[${queryEmbedding.length}차원 벡터]`
      });

      try {
        const searchResult = await milvusConnection.search(
          testCollectionName,
          [queryEmbedding],
          searchParams
        );

        console.log('\n검색 응답 상태:', searchResult.status);
        
        if (searchResult && searchResult.results && searchResult.results.length > 0) {
          console.log('\n결과:');
          
          // Milvus 2.5.x의 응답 구조에 맞게 파싱
          searchResult.results.forEach((hit, idx) => {
            console.log(`\n  [${idx + 1}]`);
            console.log(`  ID: ${hit.id}`);
            console.log(`  내용: ${hit.content || 'N/A'}`);
            console.log(`  카테고리: ${hit.category || 'N/A'}`);
            
            // distance 또는 score 확인
            const distance = hit.distance ?? hit.score;
            if (distance !== undefined) {
              console.log(`  COSINE 거리: ${distance.toFixed(4)}`);
              const similarity = 1 - distance;
              console.log(`  유사도: ${similarity.toFixed(4)} (${(similarity * 100).toFixed(1)}%)`);
            }
          });
        } else {
          console.log('결과 없음');
          
          // 디버깅: 직접 쿼리로 데이터 확인
          const debugQuery = await milvusConnection.query(
            testCollectionName, 
            '', 
            ['id', 'content', 'category'],
            10
          );
          console.log('\n디버깅 - 저장된 데이터 확인:');
          console.log(`  데이터 수: ${debugQuery.data?.length || 0}`);
          if (debugQuery.data && debugQuery.data.length > 0) {
            console.log('  첫 번째 데이터:', debugQuery.data[0]);
          }
        }
      } catch (searchError) {
        console.error('검색 에러:', searchError.message);
      }
    }

    // 8. 상세 분석 - 직접 유사도 계산
    console.log('\n\n📊 직접 계산한 유사도 비교:');
    
    const detailQuery = '안녕하세요';
    const detailQueryEmbedding = await embeddingService.embed(detailQuery);
    
    console.log(`\n"${detailQuery}"에 대한 모든 데이터의 유사도:`);
    
    const similarities = [];
    for (const item of insertData) {
      const similarity = embeddingService.cosineSimilarity(detailQueryEmbedding, item.embedding);
      const distance = 1 - similarity;
      similarities.push({
        content: item.content,
        category: item.category,
        similarity: similarity,
        distance: distance
      });
    }
    
    // 유사도 순으로 정렬
    similarities.sort((a, b) => b.similarity - a.similarity);
    
    similarities.forEach((item, idx) => {
      console.log(`\n  [${idx + 1}] "${item.content}" (${item.category})`);
      console.log(`    코사인 유사도: ${item.similarity.toFixed(4)}`);
      console.log(`    COSINE 거리: ${item.distance.toFixed(4)}`);
    });

    // 9. 문제 진단
    console.log('\n\n🔍 진단 및 해결방안:');
    console.log('1. 검색 결과가 비어있다면:');
    console.log('   - 인덱스 빌드가 완료되지 않았을 수 있음');
    console.log('   - 컬렉션이 제대로 로드되지 않았을 수 있음');
    console.log('   - 벡터 차원이 일치하지 않을 수 있음');
    console.log('\n2. 유사도 차이가 작다면:');
    console.log('   - multilingual-e5-small 모델의 특성');
    console.log('   - 짧은 텍스트의 임베딩이 유사하게 생성됨');
    console.log('   - 더 큰 모델 사용 권장 (e5-base, e5-large)');
    console.log('\n3. 개선 방안:');
    console.log('   - 유사도 임계값을 0.9 이상으로 설정');
    console.log('   - 텍스트 길이에 따른 가중치 적용');
    console.log('   - 카테고리별 다른 임계값 사용');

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
testMilvusSearchFixed();