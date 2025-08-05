import embeddingService from './src/services/embeddingService.js';
import milvusConnection from './src/config/milvus.js';

async function testSimilarityFinal() {
  try {
    console.log('=== 최종 유사도 테스트 ===\n');

    // 1. 서비스 초기화
    await milvusConnection.connect();
    if (!embeddingService.isInitialized) {
      await embeddingService.initialize();
    }

    // 2. 테스트 데이터로 검색
    const testQueries = [
      { query: '안녕하세요', expectedSimilar: ['안녕하십니까', '반갑습니다', 'Hello'] },
      { query: '날씨가 좋네요', expectedSimilar: ['오늘 날씨가 좋네요', '비가 오고 있어요'] },
      { query: '코딩', expectedSimilar: ['프로그래밍은 재미있어요', '코딩을 배우고 있습니다'] },
      { query: '먹고 싶어요', expectedSimilar: ['저녁 메뉴는 피자입니다', '커피 한잔 하실래요?'] }
    ];

    for (const testCase of testQueries) {
      console.log(`\n📍 검색: "${testCase.query}"`);
      console.log(`   예상 유사 결과: ${testCase.expectedSimilar.join(', ')}`);

      try {
        // embeddingService의 searchSimilar 메서드 사용
        const results = await embeddingService.searchSimilar({
          text: testCase.query,
          limit: 5
        });

        if (results.length > 0) {
          console.log('\n   검색 결과:');
          results.forEach((result, idx) => {
            console.log(`   ${idx + 1}. "${result.content || 'N/A'}"`);
            console.log(`      - 유사도: ${result.similarity?.toFixed(4) || 'N/A'} (${((result.similarity || 0) * 100).toFixed(1)}%)`);
            console.log(`      - 거리: ${result.distance?.toFixed(4) || 'N/A'}`);
            console.log(`      - 카테고리: ${result.category || 'N/A'}`);
          });
        } else {
          console.log('   결과 없음');
        }
      } catch (error) {
        console.error(`   검색 실패: ${error.message}`);
      }
    }

    // 3. 유사도 임계값별 분석
    console.log('\n\n📊 유사도 임계값별 분석:');
    
    const thresholds = [0.5, 0.6, 0.7, 0.8, 0.9];
    const analysisQuery = '안녕';
    
    console.log(`\n쿼리: "${analysisQuery}"`);
    
    // 모든 결과 가져오기 (필터링 없이)
    const allResults = await embeddingService.searchSimilar({
      text: analysisQuery,
      limit: 20
    });

    for (const threshold of thresholds) {
      const filteredResults = allResults.filter(r => (r.similarity || 0) >= threshold);
      console.log(`\n임계값 ${threshold} 이상: ${filteredResults.length}개 결과`);
      if (filteredResults.length > 0 && filteredResults.length <= 5) {
        filteredResults.forEach(r => {
          console.log(`  - "${r.content}" (유사도: ${r.similarity?.toFixed(4)})`);
        });
      }
    }

    // 4. 모델 특성 분석
    console.log('\n\n🔍 모델 특성 분석:');
    
    // 동일 텍스트 테스트
    const sameText = '테스트 문장입니다';
    const sameEmbed1 = await embeddingService.embed(sameText);
    const sameEmbed2 = await embeddingService.embed(sameText);
    const sameSimilarity = embeddingService.cosineSimilarity(sameEmbed1, sameEmbed2);
    console.log(`\n동일 텍스트 유사도: ${sameSimilarity.toFixed(6)}`);
    console.log('(1.0이어야 정상)');

    // 완전히 다른 텍스트 테스트
    const diffTexts = [
      ['프로그래밍', '날씨'],
      ['음식', '코딩'],
      ['안녕하세요', '저녁 메뉴는 피자입니다']
    ];

    console.log('\n서로 다른 주제 간 유사도:');
    for (const [text1, text2] of diffTexts) {
      const embed1 = await embeddingService.embed(text1);
      const embed2 = await embeddingService.embed(text2);
      const similarity = embeddingService.cosineSimilarity(embed1, embed2);
      console.log(`  "${text1}" ↔ "${text2}": ${similarity.toFixed(4)}`);
    }

    // 5. 권장사항
    console.log('\n\n💡 분석 결과 및 권장사항:');
    console.log('\n1. 현재 상황:');
    console.log('   - multilingual-e5-small 모델은 전반적으로 높은 유사도를 생성');
    console.log('   - 짧은 텍스트일수록 유사도가 더 높게 나타남');
    console.log('   - 다국어 지원으로 인해 언어 간 구분이 약함');
    
    console.log('\n2. 유사도 임계값 권장:');
    console.log('   - 일반적인 검색: 0.7 이상');
    console.log('   - 정확한 매칭: 0.8 이상');
    console.log('   - 매우 엄격한 매칭: 0.9 이상');
    
    console.log('\n3. 개선 방안:');
    console.log('   - 더 큰 모델 사용 (e5-base, e5-large)');
    console.log('   - 도메인별 fine-tuning');
    console.log('   - 텍스트 길이에 따른 가중치 적용');
    console.log('   - 메타데이터 필터링 병행');
    
    console.log('\n4. 코드 수정 사항:');
    console.log('   - Milvus 2.5.x의 COSINE 메트릭 반환값 해석 수정');
    console.log('   - hit.distance는 실제로 유사도 값 (0~1)');
    console.log('   - 실제 거리 = 1 - 유사도로 계산');
    console.log('   - 유사도 기준으로 정렬 및 필터링');

  } catch (error) {
    console.error('❌ 테스트 실패:', error);
    console.error('에러 상세:', error.stack);
  } finally {
    await milvusConnection.disconnect();
    process.exit(0);
  }
}

// 테스트 실행
testSimilarityFinal();