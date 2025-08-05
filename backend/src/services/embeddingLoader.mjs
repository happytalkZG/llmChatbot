// ES Module 파일 (.mjs)로 @xenova/transformers를 로드
import { pipeline } from '@xenova/transformers';

/**
 * 임베딩 파이프라인 생성
 * @param {string} modelName - 모델 이름
 * @param {Object} options - 옵션
 * @returns {Promise<Object>} 파이프라인 객체
 */
export async function createPipeline(modelName, options = {}) {
  return await pipeline('feature-extraction', modelName, options);
}

export { pipeline };