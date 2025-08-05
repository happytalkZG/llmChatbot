/**
 * 텍스트 청킹 유틸리티
 * 긴 텍스트를 의미 있는 작은 단위로 분할
 */

// 청킹 전략 열거형
export const ChunkingStrategy = {
  FIXED_SIZE: 'fixed_size', // 고정 크기로 분할
  SENTENCE: 'sentence', // 문장 단위로 분할
  PARAGRAPH: 'paragraph', // 문단 단위로 분할
  SEMANTIC: 'semantic', // 의미 단위로 분할 (향후 구현)
};

/**
 * 텍스트를 청크로 분할하는 메인 함수
 * @param {string} text - 분할할 텍스트
 * @param {Object} options - 청킹 옵션
 * @returns {Array} 청크 배열
 */
export function chunkText(text, options = {}) {
  const {
    strategy = ChunkingStrategy.FIXED_SIZE,
    chunkSize = 500,
    overlap = 100,
    minChunkSize = 100,
  } = options;

  // 빈 텍스트 처리
  if (!text || text.trim().length === 0) {
    return [];
  }

  switch (strategy) {
    case ChunkingStrategy.FIXED_SIZE:
      return chunkByFixedSize(text, chunkSize, overlap, minChunkSize);
    case ChunkingStrategy.SENTENCE:
      return chunkBySentence(text, chunkSize, overlap, minChunkSize);
    case ChunkingStrategy.PARAGRAPH:
      return chunkByParagraph(text, chunkSize, overlap, minChunkSize);
    default:
      return chunkByFixedSize(text, chunkSize, overlap, minChunkSize);
  }
}

/**
 * 고정 크기로 텍스트 분할
 * @private
 */
function chunkByFixedSize(text, chunkSize, overlap, minChunkSize) {
  const chunks = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + chunkSize, text.length);

    // 단어 중간에서 자르지 않도록 조정
    if (end < text.length) {
      // 가장 가까운 공백, 마침표, 줄바꿈 찾기
      const lastSpace = text.lastIndexOf(' ', end);
      const lastPeriod = text.lastIndexOf('.', end);
      const lastNewline = text.lastIndexOf('\n', end);

      // 가장 적절한 구분점 선택
      const breakPoints = [lastSpace, lastPeriod, lastNewline].filter(
        (p) => p > start + minChunkSize
      );
      if (breakPoints.length > 0) {
        end = Math.max(...breakPoints) + 1;
      }
    }

    const chunkContent = text.substring(start, end).trim();

    chunks.push({
      content: chunkContent,
      startIndex: start,
      endIndex: end,
      chunkIndex: chunks.length,
    });

    // 청크가 추가된 경우에만 오버랩 적용
    start = end - overlap;

    // 오버랩이 너무 크거나 음수가 되면 조정
    if (chunks.length > 0 && start <= chunks[chunks.length - 1].startIndex) {
      start = end;
    }

    // start가 음수가 되지 않도록 보장
    if (start < 0) {
      start = end;
    }

    // 무한루프 방지: start가 전혀 진행되지 않는 경우
    if (start >= text.length - 1) {
      break;
    }
  }

  return chunks;
}

/**
 * 문장 단위로 텍스트 분할
 * @private
 */
function chunkBySentence(text, chunkSize, overlap, minChunkSize) {
  // 문장 분리 정규식 (한국어와 영어 모두 지원)
  const sentenceRegex = /[.!?。！？]\s*/g;
  const sentences = text
    .split(sentenceRegex)
    .filter((s) => s.trim().length > 0);

  const chunks = [];
  let currentChunk = [];
  let currentLength = 0;
  let startIndex = 0;
  let currentStartIndex = 0;

  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i].trim();
    const sentenceLength = sentence.length;

    // 현재 청크에 문장 추가 시 크기 초과 확인
    if (currentLength + sentenceLength > chunkSize && currentChunk.length > 0) {
      // 현재 청크 저장
      const chunkContent = currentChunk.join('. ') + '.';
      if (chunkContent.length >= minChunkSize) {
        chunks.push({
          content: chunkContent,
          startIndex: currentStartIndex,
          endIndex: startIndex,
          chunkIndex: chunks.length,
        });
      }

      // 오버랩 처리: 이전 청크의 마지막 몇 문장을 새 청크에 포함
      const overlapSentences = Math.ceil(overlap / 100); // 오버랩 비율로 문장 수 계산
      currentChunk = currentChunk.slice(-overlapSentences);
      currentLength = currentChunk.join('. ').length;
      currentStartIndex = startIndex - currentLength;
    }

    currentChunk.push(sentence);
    currentLength += sentenceLength + 2; // 마침표와 공백 고려
    startIndex += sentenceLength + 2;
  }

  // 마지막 청크 처리
  if (currentChunk.length > 0) {
    const chunkContent = currentChunk.join('. ') + '.';
    if (chunkContent.length >= minChunkSize) {
      chunks.push({
        content: chunkContent,
        startIndex: currentStartIndex,
        endIndex: text.length,
        chunkIndex: chunks.length,
      });
    }
  }

  return chunks;
}

/**
 * 문단 단위로 텍스트 분할
 * @private
 */
function chunkByParagraph(text, chunkSize, overlap, minChunkSize) {
  // 문단 분리 (빈 줄로 구분)
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0);

  const chunks = [];
  let currentChunk = [];
  let currentLength = 0;
  let startIndex = 0;
  let currentStartIndex = 0;

  for (let i = 0; i < paragraphs.length; i++) {
    const paragraph = paragraphs[i].trim();
    const paragraphLength = paragraph.length;

    // 단일 문단이 chunkSize보다 큰 경우
    if (paragraphLength > chunkSize) {
      // 현재 청크가 있다면 먼저 저장
      if (currentChunk.length > 0) {
        const chunkContent = currentChunk.join('\n\n');
        if (chunkContent.length >= minChunkSize) {
          chunks.push({
            content: chunkContent,
            startIndex: currentStartIndex,
            endIndex: startIndex,
            chunkIndex: chunks.length,
          });
        }
        currentChunk = [];
        currentLength = 0;
        currentStartIndex = startIndex;
      }

      // 큰 문단은 고정 크기로 분할
      const subChunks = chunkByFixedSize(
        paragraph,
        chunkSize,
        overlap,
        minChunkSize
      );
      for (const subChunk of subChunks) {
        chunks.push({
          content: subChunk.content,
          startIndex: startIndex + subChunk.startIndex,
          endIndex: startIndex + subChunk.endIndex,
          chunkIndex: chunks.length,
        });
      }
      startIndex += paragraphLength + 2;
      continue;
    }

    // 현재 청크에 문단 추가 시 크기 초과 확인
    if (
      currentLength + paragraphLength > chunkSize &&
      currentChunk.length > 0
    ) {
      // 현재 청크 저장
      const chunkContent = currentChunk.join('\n\n');
      if (chunkContent.length >= minChunkSize) {
        chunks.push({
          content: chunkContent,
          startIndex: currentStartIndex,
          endIndex: startIndex,
          chunkIndex: chunks.length,
        });
      }

      // 오버랩 처리
      currentChunk =
        overlap > 0 && chunks.length > 0
          ? [currentChunk[currentChunk.length - 1]]
          : [];
      currentLength = currentChunk.length > 0 ? currentChunk[0].length : 0;
      currentStartIndex = startIndex - currentLength;
    }

    currentChunk.push(paragraph);
    currentLength += paragraphLength + 2;
    startIndex += paragraphLength + 2;
  }

  // 마지막 청크 처리
  if (currentChunk.length > 0) {
    const chunkContent = currentChunk.join('\n\n');
    if (chunkContent.length >= minChunkSize) {
      chunks.push({
        content: chunkContent,
        startIndex: currentStartIndex,
        endIndex: text.length,
        chunkIndex: chunks.length,
      });
    }
  }

  return chunks;
}

/**
 * 청크 메타데이터 추출
 * @param {string} chunk - 청크 텍스트
 * @returns {Object} 메타데이터
 */
export function extractChunkMetadata(chunk) {
  return {
    wordCount: chunk.split(/\s+/).length,
    charCount: chunk.length,
    hasCode: /```|<code>|function|class|const|let|var/.test(chunk),
    hasKorean: /[가-힣]/.test(chunk),
    hasEnglish: /[a-zA-Z]/.test(chunk),
    hasChinese: /[\u4e00-\u9fa5]/.test(chunk),
    language: detectPrimaryLanguage(chunk),
  };
}

/**
 * 주 언어 감지
 * @private
 */
function detectPrimaryLanguage(text) {
  const koreanCount = (text.match(/[가-힣]/g) || []).length;
  const englishCount = (text.match(/[a-zA-Z]/g) || []).length;
  const chineseCount = (text.match(/[\u4e00-\u9fa5]/g) || []).length;

  const total = koreanCount + englishCount + chineseCount;
  if (total === 0) return 'unknown';

  if (koreanCount / total > 0.5) return 'ko';
  if (englishCount / total > 0.5) return 'en';
  if (chineseCount / total > 0.5) return 'zh';

  return 'mixed';
}

/**
 * 청킹 결과 검증
 * @param {Array} chunks - 청크 배열
 * @param {string} originalText - 원본 텍스트
 * @returns {Object} 검증 결과
 */
export function validateChunking(chunks, originalText) {
  const issues = [];

  // 빈 배열 처리
  if (!chunks || chunks.length === 0) {
    return {
      valid: true,
      issues: ['텍스트가 minChunkSize보다 작아 청크가 생성되지 않았습니다.'],
      stats: {
        totalChunks: 0,
        averageChunkSize: 0,
        coverage: 0,
        minChunkSize: 0,
        maxChunkSize: 0,
      },
    };
  }

  // 빈 청크 확인
  const emptyChunks = chunks.filter(
    (c) => !c.content || c.content.trim().length === 0
  );
  if (emptyChunks.length > 0) {
    issues.push(`${emptyChunks.length}개의 빈 청크가 발견되었습니다.`);
  }

  // 인덱스 순서 확인
  for (let i = 1; i < chunks.length; i++) {
    if (chunks[i].startIndex < chunks[i - 1].startIndex) {
      issues.push(`청크 ${i}의 인덱스 순서가 잘못되었습니다.`);
    }
  }

  // 커버리지 확인 (원본 텍스트의 중요 부분이 누락되지 않았는지)
  const totalChunkLength = chunks.reduce((sum, c) => sum + c.content.length, 0);
  const coverage = totalChunkLength / originalText.length;

  return {
    valid: issues.length === 0,
    issues,
    stats: {
      totalChunks: chunks.length,
      averageChunkSize: totalChunkLength / chunks.length,
      coverage: coverage,
      minChunkSize: Math.min(...chunks.map((c) => c.content.length)),
      maxChunkSize: Math.max(...chunks.map((c) => c.content.length)),
    },
  };
}
