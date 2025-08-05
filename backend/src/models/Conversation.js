import mongoose from 'mongoose';
import { LlmService } from '../services/llmService.js';

// 메시지 스키마 (임베딩 패턴)
const messageSchema = new mongoose.Schema(
  {
    _id: 0,
    // 메시지 역할 (사용자, AI, 시스템)
    role: {
      type: String,
      enum: ['user', 'model', 'system', 'tools'],
      required: true,
    },

    type: {
      type: String,
      enum: [
        'text',
        'image',
        'code',
        'error',
        'loading',
        'tool_call',
        'tool_result',
      ],
      required: true,
    },

    // 메시지 내용
    parts: [
      {
        _id: false,
        text: String,
        functionCall: Object,
        functionResponse: Object,
      },
    ],

    // AI 응답 관련 메타데이터
    metadata: {
      _id: false,
      // 사용된 AI 모델
      model: {
        type: String,
      },
      // 토큰 사용량
      tokens: {
        prompt: Number,
        completion: Number,
        total: Number,
      },
      // 응답 완료 이유
      finishReason: {
        type: String,
        enum: ['stop', 'length', 'function_call', 'content_filter', 'null'],
      },
      // 응답 시간 (ms)
      responseTime: Number,
      // 에러 정보
      error: {
        code: String,
        message: String,
      },
      // 감정 분석 (선택적)
      sentiment: {
        type: String,
        enum: ['positive', 'neutral', 'negative'],
      },
      // 임베딩 참조
      embeddingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Embedding',
      },
    },

    // 삭제 여부
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: Date,
  },
  {
    timestamps: true,
  }
);

// 대화 스키마
const conversationSchema = new mongoose.Schema(
  {
    // 사용자 참조
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // 대화 제목 (자동 생성 또는 사용자 지정)
    title: {
      type: String,
      default: 'New Conversation',
      maxlength: 200,
    },

    // AI 모델 설정
    aiSettings: {
      model: {
        type: String,
        default: 'gemini-2.0-flash',
        enum: ['gemini-pro', 'gemini-2.0-flash'],
      },
      temperature: {
        type: Number,
        default: 0.7,
        min: 0,
        max: 2,
      },
      maxTokens: {
        type: Number,
        default: 1000,
        min: 1,
        max: 4000,
      },
      topP: {
        type: Number,
        default: 1,
        min: 0,
        max: 1,
      },
      frequencyPenalty: {
        type: Number,
        default: 0,
        min: -2,
        max: 2,
      },
      presencePenalty: {
        type: Number,
        default: 0,
        min: -2,
        max: 2,
      },
    },

    // 시스템 프롬프트
    systemPrompt: {
      type: String,
      maxlength: 2000,
      default: 'You are a helpful AI assistant.',
    },

    // 대화 컨텍스트 (선택적)
    context: {
      domain: String, // 예: 'customer_support', 'education', 'coding'
      language: {
        type: String,
        default: 'ko',
      },
      customInstructions: String,
    },

    // 임베딩된 메시지 (최근 100개만 유지)
    messages: [messageSchema],

    summary: [String],

    // NoSQL 최적화를 위한 메타데이터 (컴퓨티드 패턴)
    metadata: {
      messageCount: {
        type: Number,
        default: 0,
      },
      totalTokens: {
        type: Number,
        default: 0,
      },
      lastMessage: {
        role: String,
        content: Object,
        timestamp: Date,
      },
      archivedMessageCount: {
        type: Number,
        default: 0,
      },
    },

    // 대화 상태
    status: {
      type: String,
      enum: ['active', 'archived', 'deleted'],
      default: 'active',
    },

    // 태그 (분류용)
    tags: [
      {
        type: String,
        lowercase: true,
        trim: true,
      },
    ],

    // 즐겨찾기
    isFavorite: {
      type: Boolean,
      default: false,
    },

    // 공유 설정
    sharing: {
      isPublic: {
        type: Boolean,
        default: false,
      },
      shareId: String,
      sharedAt: Date,
    },
  },
  {
    timestamps: true,
  }
);

// 인덱스
conversationSchema.index({ userId: 1, createdAt: -1 }); // 사용자별 최신 대화
conversationSchema.index({ userId: 1, status: 1 }); // 상태별 필터링
conversationSchema.index({ 'metadata.lastMessage.timestamp': -1 }); // 최신 활동 순
conversationSchema.index({ 'sharing.shareId': 1 }, { sparse: true }); // 공유 링크

// 최근 메시지 조회
conversationSchema.methods.getRecentMessages = function (
  limit = 50,
  before = null
) {
  let messages = this.messages;

  if (before) {
    const beforeDate = new Date(before);
    messages = messages.filter((msg) => msg.createdAt < beforeDate);
  }

  return messages.slice(-limit);
};

// 대화 요약 생성 (처음 몇 메시지 기반)
conversationSchema.methods.generateTitle = function () {
  const firstUserMessage = this.messages.find((msg) => msg.role === 'user');
  if (!firstUserMessage) return;
  // 첫 사용자 메시지의 처음 50자를 제목으로

  const firstmessage = firstUserMessage.parts[0].text;
  this.title =
    firstmessage.substring(0, 50) + (firstmessage.length > 50 ? '...' : '');
};

// 정적 메서드

// 사용자의 대화 목록 조회
conversationSchema.statics.findUserConversations = async function (
  userId,
  options = {}
) {
  const {
    limit = 20,
    skip = 0,
    status = 'active',
    sortBy = 'lastMessage', // 'lastMessage' 또는 'created'
  } = options;

  const query = { userId };

  if (status !== 'all') {
    query.status = status;
  }

  const sortOption =
    sortBy === 'lastMessage'
      ? { 'metadata.lastMessage.timestamp': -1 }
      : { createdAt: -1 };

  return this.find(query).sort(sortOption).limit(limit).skip(skip).lean();
};

// 저장 전 미들웨어
conversationSchema.pre('save', function (next) {
  // 첫 저장시 자동 제목
  if (this.messages.length > 0 && this.title === 'New Conversation') {
    this.generateTitle();
  }

  // if (this.messages.length % 20 === 0) {
  //   this.gemerateSummary(this.messages.slice(-30));
  // }

  next();
});

conversationSchema.post('save', async function (doc, next) {
  //메시지가 초과시 만든다.
  const length = process.env.CHAT_SUMMARY_COUNT;
  const totalMessageCount = Math.floor(this.messages.length / length);
  const summaryCount = this.summary.length;
  const lastMessage = this.messages.slice(-1);
  if (!lastMessage || lastMessage.length > 1) return;

  const isModelAnswer =
    lastMessage[0].role === 'model' && lastMessage[0].type === 'text';

  if (totalMessageCount > summaryCount && isModelAnswer) {
    const agentService = new LlmService(
      `너는 요약 전문가야. 추후 언어모델이 이해하기 좋은 형태로 요약해주세요.`
    );
    const startIdx = summaryCount * length;
    const endIdx = (summaryCount + 1) * length;
    const conversationHistory = this.messages
      .slice(startIdx, endIdx)
      .map(({ role, parts }) => ({ role, parts }));
    const aiAnswer = await agentService.answer([
      ...conversationHistory,
      {
        role: 'user',
        parts: [
          {
            text: '지금까지의 대화를 자세하게 요약해 주세요.',
          },
        ],
      },
    ]);

    const summrayText = aiAnswer.parts[0].text;
    this.summary.push(summrayText);
    this.save();
  }

  next();
});

// 타임스탬프 설정
conversationSchema.set('timestamps', true);

// JSON 변환 설정
conversationSchema.set('toJSON', {
  transform: function (doc, ret) {
    delete ret.__v;
    return ret;
  },
});

const Conversation = mongoose.model('Conversation', conversationSchema);

export default Conversation;
