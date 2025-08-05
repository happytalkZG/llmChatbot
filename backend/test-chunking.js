// 청킹 테스트
const text = "이것은 첫 번째 문장입니다. 이것은 두 번째 문장입니다. 이것은 세 번째 문장입니다.";

// 문장 분리 테스트
const sentenceRegex = /[.!?。！？]\s*/g;
const sentences = text.split(sentenceRegex);
console.log('원본 텍스트:', text);
console.log('분리된 문장들:', sentences);
console.log('필터링 전 문장 수:', sentences.length);

const filteredSentences = sentences.filter((s) => s.trim().length > 0);
console.log('필터링된 문장들:', filteredSentences);
console.log('필터링 후 문장 수:', filteredSentences.length);

// 더 나은 방법: 구분자를 유지하면서 분리
const betterSentences = text.match(/[^.!?。！？]+[.!?。！？]?/g) || [];
console.log('\n더 나은 방법의 결과:', betterSentences);