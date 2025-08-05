import embeddingService from './src/services/embeddingService.js';
import milvusConnection from './src/config/milvus.js';

async function analyzeSimilarityIssue() {
  try {
    console.log('=== 유사도 차이 문제 심화 분석 ===\n');

    // 1. 서비스 초기화
    await milvusConnection.connect();
    if (!embeddingService.isInitialized) {
      await embeddingService.initialize();
    }

    // 2. 다양한 테스트 케이스
    const testCases = [
      // 매우 유사한 문장들
      { text: '오늘 날씨가 정말 좋네요', category: 'weather' },
      { text: '오늘 날씨가 매우 좋습니다', category: 'weather' },
      { text: '날씨가 참 좋네요', category: 'weather' },
      
      // 관련있지만 다른 문장들
      { text: '비가 오고 있어요', category: 'weather' },
      { text: '눈이 내리네요', category: 'weather' },
      
      // 완전히 다른 주제들
      { text: '프로그래밍은 재미있어요', category: 'tech' },
      { text: '코딩을 배우고 있습니다', category: 'tech' },
      { text: '저녁 메뉴는 피자입니다', category: 'food' },
      { text: '커피 한잔 하실래요?', category: 'food' },
      
      // 다른 언어
      { text: 'The weather is nice today', category: 'weather_en' },
      { text: 'It is raining', category: 'weather_en' },
      { text: 'Programming is fun', category: 'tech_en' },
    ];

    // 3. 임베딩 생성 (다양한 옵션 테스트)
    console.log('📊 임베딩 생성 옵션별 비교:\n');
    
    const options = [
      { name: '기본 설정', opts: {} },
      { name: '정규화 없음', opts: { normalize: false } },
      { name: 'CLS 풀링', opts: { pooling: 'cls' } },
      { name: '정규화 없음 + CLS', opts: { normalize: false, pooling: 'cls' } }
    ];

    for (const { name, opts } of options) {
      console.log(`\n🔧 ${name}:`);
      
      // 첫 번째 문장 기준으로 테스트
      const baseText = testCases[0].text;
      const baseEmbed = await embeddingService.embed(baseText, opts);
      
      // 벡터 노름 계산
      const norm = Math.sqrt(baseEmbed.reduce((sum, val) => sum + val * val, 0));
      console.log(`  벡터 노름: ${norm.toFixed(4)}`);
      
      // 몇 가지 유사도 계산
      for (let i = 1; i <= 3; i++) {
        const compareEmbed = await embeddingService.embed(testCases[i].text, opts);
        const similarity = embeddingService.cosineSimilarity(baseEmbed, compareEmbed);
        console.log(`  "${baseText}" ↔ "${testCases[i].text}"`);
        console.log(`    유사도: ${similarity.toFixed(4)}`);
      }
    }

    // 4. 전처리 영향 분석
    console.log('\n\n📝 텍스트 전처리 영향 분석:');
    
    const originalText = '안녕하세요 반갑습니다';
    const variations = [
      { desc: '원본', text: originalText },
      { desc: 'query 프리픽스', text: `query: ${originalText}` },
      { desc: '공백 제거', text: originalText.replace(/\s+/g, '') },
      { desc: '대문자', text: originalText.toUpperCase() },
      { desc: '문장부호 추가', text: `${originalText}!` },
      { desc: '이모지 추가', text: `${originalText} 😊` }
    ];

    const originalEmbed = await embeddingService.embed(originalText);
    
    for (const { desc, text } of variations) {
      const embed = await embeddingService.embed(text);
      const similarity = embeddingService.cosineSimilarity(originalEmbed, embed);
      console.log(`  ${desc}: "${text}"`);
      console.log(`    유사도: ${similarity.toFixed(4)} (차이: ${(1 - similarity).toFixed(4)})`);
    }

    // 5. 카테고리별 평균 유사도 분석
    console.log('\n\n📈 카테고리별 유사도 분석:');
    
    const embeddings = {};
    for (const testCase of testCases) {
      embeddings[testCase.text] = await embeddingService.embed(testCase.text);
    }

    const categories = [...new Set(testCases.map(tc => tc.category))];
    
    for (const category of categories) {
      const categoryTexts = testCases.filter(tc => tc.category === category);
      
      if (categoryTexts.length > 1) {
        console.log(`\n${category} 카테고리 내 유사도:`);
        
        let totalSim = 0;
        let count = 0;
        
        for (let i = 0; i < categoryTexts.length; i++) {
          for (let j = i + 1; j < categoryTexts.length; j++) {
            const sim = embeddingService.cosineSimilarity(
              embeddings[categoryTexts[i].text],
              embeddings[categoryTexts[j].text]
            );
            console.log(`  "${categoryTexts[i].text}" ↔ "${categoryTexts[j].text}": ${sim.toFixed(4)}`);
            totalSim += sim;
            count++;
          }
        }
        
        if (count > 0) {
          console.log(`  평균 유사도: ${(totalSim / count).toFixed(4)}`);
        }
      }
    }

    // 6. 카테고리 간 평균 유사도
    console.log('\n\n🔀 카테고리 간 유사도:');
    
    const categoryPairs = [
      ['weather', 'tech'],
      ['weather', 'food'],
      ['tech', 'food'],
      ['weather', 'weather_en'],
      ['tech', 'tech_en']
    ];

    for (const [cat1, cat2] of categoryPairs) {
      const cat1Texts = testCases.filter(tc => tc.category === cat1);
      const cat2Texts = testCases.filter(tc => tc.category === cat2);
      
      if (cat1Texts.length > 0 && cat2Texts.length > 0) {
        let totalSim = 0;
        let count = 0;
        
        for (const text1 of cat1Texts) {
          for (const text2 of cat2Texts) {
            const sim = embeddingService.cosineSimilarity(
              embeddings[text1.text],
              embeddings[text2.text]
            );
            totalSim += sim;
            count++;
          }
        }
        
        console.log(`  ${cat1} ↔ ${cat2}: 평균 ${(totalSim / count).toFixed(4)}`);
      }
    }

    // 7. 문제 진단 및 해결책
    console.log('\n\n🔍 문제 진단:');
    console.log('1. multilingual-e5-small 모델의 특성:');
    console.log('   - 다국어 지원으로 인해 언어별 구분이 약할 수 있음');
    console.log('   - 384차원으로 상대적으로 작은 임베딩 공간');
    console.log('   - 정규화된 벡터로 모든 벡터의 노름이 1');
    
    console.log('\n2. 유사도가 높게 나오는 원인:');
    console.log('   - 짧은 텍스트에 "query: " 프리픽스 자동 추가');
    console.log('   - 모델이 의미적 유사성에 매우 민감함');
    console.log('   - 다국어 모델 특성상 언어 간 유사도도 높음');
    
    console.log('\n3. 개선 방안:');
    console.log('   - 더 큰 차원의 모델 사용 (예: e5-large)');
    console.log('   - 도메인 특화 fine-tuning');
    console.log('   - 유사도 임계값 조정 (0.8 → 0.9)');
    console.log('   - 텍스트 전처리 일관성 유지');
    console.log('   - 카테고리별 다른 임계값 적용');

  } catch (error) {
    console.error('❌ 분석 실패:', error);
  } finally {
    await milvusConnection.disconnect();
    process.exit(0);
  }
}

// 분석 실행
analyzeSimilarityIssue();