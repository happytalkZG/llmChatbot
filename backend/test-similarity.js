import embeddingService from './src/services/embeddingService.js';
import milvusConnection from './src/config/milvus.js';
import { MetricType } from '@zilliz/milvus2-sdk-node';

async function testSimilarity() {
  try {
    console.log('=== 유사도 테스트 시작 ===\n');

    // 1. 서비스 초기화
    await milvusConnection.connect();
    if (!embeddingService.isInitialized) {
      await embeddingService.initialize();
    }

    // 2. 테스트 텍스트들
    const testTexts = [
      '안녕하세요',
      '안녕하십니까',
      '안녕',
      '반갑습니다',
      'Hello',
      'Hi',
      '오늘 날씨가 좋네요',
      '완전히 다른 주제입니다'
    ];

    console.log('📝 테스트 텍스트들:');
    testTexts.forEach((text, idx) => {
      console.log(`  ${idx}: ${text}`);
    });

    // 3. 각 텍스트의 임베딩 생성
    console.log('\n🔄 임베딩 생성 중...');
    const embeddings = {};
    for (const text of testTexts) {
      const embedding = await embeddingService.embed(text);
      embeddings[text] = embedding;
      console.log(`✅ "${text}" → ${embedding.length}차원 벡터`);
      
      // 벡터의 일부 값 출력 (디버깅용)
      console.log(`   처음 5개 값: [${embedding.slice(0, 5).map(v => v.toFixed(4)).join(', ')}...]`);
      
      // 벡터 정규화 확인
      const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
      console.log(`   벡터 노름: ${norm.toFixed(4)}`);
    }

    // 4. 코사인 유사도 계산
    console.log('\n📊 코사인 유사도 매트릭스:');
    console.log('(1에 가까울수록 유사, -1에 가까울수록 반대)\n');

    // 헤더 출력
    console.log('     ', testTexts.map((_, idx) => idx.toString().padStart(5)).join(' '));
    
    for (let i = 0; i < testTexts.length; i++) {
      const similarities = [];
      for (let j = 0; j < testTexts.length; j++) {
        const sim = embeddingService.cosineSimilarity(
          embeddings[testTexts[i]], 
          embeddings[testTexts[j]]
        );
        similarities.push(sim.toFixed(3));
      }
      console.log(`${i}: `, similarities.map(s => s.padStart(5)).join(' '), ` | ${testTexts[i]}`);
    }

    // 5. COSINE 거리 계산 (Milvus에서 사용)
    console.log('\n📏 COSINE 거리 매트릭스:');
    console.log('(0에 가까울수록 유사, 2에 가까울수록 다름)\n');

    console.log('     ', testTexts.map((_, idx) => idx.toString().padStart(5)).join(' '));
    
    for (let i = 0; i < testTexts.length; i++) {
      const distances = [];
      for (let j = 0; j < testTexts.length; j++) {
        // COSINE 거리 = 1 - 코사인 유사도
        const sim = embeddingService.cosineSimilarity(
          embeddings[testTexts[i]], 
          embeddings[testTexts[j]]
        );
        const distance = 1 - sim;
        distances.push(distance.toFixed(3));
      }
      console.log(`${i}: `, distances.map(d => d.padStart(5)).join(' '), ` | ${testTexts[i]}`);
    }

    // 6. 특정 예시 분석
    console.log('\n🔍 특정 예시 상세 분석:');
    const pairs = [
      ['안녕하세요', '안녕하십니까'],
      ['안녕하세요', '반갑습니다'],
      ['안녕하세요', 'Hello'],
      ['안녕하세요', '오늘 날씨가 좋네요'],
      ['Hello', 'Hi']
    ];

    for (const [text1, text2] of pairs) {
      const vec1 = embeddings[text1];
      const vec2 = embeddings[text2];
      const cosineSim = embeddingService.cosineSimilarity(vec1, vec2);
      const cosineDistance = 1 - cosineSim;
      
      console.log(`\n"${text1}" ↔ "${text2}":`);
      console.log(`  코사인 유사도: ${cosineSim.toFixed(4)}`);
      console.log(`  COSINE 거리: ${cosineDistance.toFixed(4)}`);
      console.log(`  유사도 백분율: ${(cosineSim * 100).toFixed(1)}%`);
    }

    // 7. 임베딩 모델 정보
    console.log('\n📌 임베딩 모델 정보:');
    const modelInfo = embeddingService.getModelInfo();
    console.log(`  모델명: ${modelInfo.modelName}`);
    console.log(`  차원: ${modelInfo.dimension}`);
    console.log(`  정규화: normalize=true (기본값)`);
    console.log(`  풀링: mean pooling`);

    // 8. 권장사항
    console.log('\n💡 분석 결과 및 권장사항:');
    console.log('1. 현재 multilingual-e5-small 모델은 정규화된 벡터를 생성합니다.');
    console.log('2. "query: " 프리픽스가 짧은 텍스트에 자동으로 추가됩니다.');
    console.log('3. Milvus의 COSINE 메트릭은 1-코사인유사도로 계산됩니다.');
    console.log('4. 유사도가 너무 높게 나온다면 다음을 확인하세요:');
    console.log('   - 임베딩 생성 시 동일한 옵션 사용 여부');
    console.log('   - 텍스트 전처리 일관성');
    console.log('   - 모델의 언어별 성능 차이');

  } catch (error) {
    console.error('❌ 테스트 실패:', error);
  } finally {
    await milvusConnection.disconnect();
    process.exit(0);
  }
}

// 테스트 실행
testSimilarity();