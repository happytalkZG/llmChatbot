// 모든 모델을 중앙에서 관리하여 순환 참조 문제 방지
import mongoose from 'mongoose';

// 모델 로드 순서 중요: 다른 모델에서 참조하는 모델을 먼저 로드
import './Conversation.js';
import './Tool.js';
import './Rag.js';

// 필요한 경우 추가 모델들도 여기에 로드
// import './File.js';

// 모델 export
export default {
  Conversation: mongoose.model('Conversation'),
  Tool: mongoose.model('Tool'),
  Rag: mongoose.model('Rag'),
};
