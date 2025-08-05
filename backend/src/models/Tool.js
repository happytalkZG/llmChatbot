import mongoose from 'mongoose';

// 도구 파라미터 스키마
const toolParameterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      required: true,
      enum: ['string', 'number', 'boolean', 'object', 'array'],
    },
    description: {
      type: String,
      required: true,
    },
    required: {
      type: Boolean,
      default: false,
    },
    defaultValue: {
      type: mongoose.Schema.Types.Mixed,
    },

    // 중첩된 객체 지원
    properties: {
      type: [this], // 재귀적 참조
      default: undefined,
    },

    // 배열 아이템 정의
    items: {
      type: {
        type: String,
        enum: ['string', 'number', 'boolean', 'object'],
      },
      properties: {
        type: [this], // 재귀적 참조
        default: undefined,
      },
    },
  },
  { _id: false }
);

// 도구 스키마
const toolSchema = new mongoose.Schema(
  {
    // 기본 정보
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: [2, '도구 이름은 최소 2자 이상이어야 합니다.'],
      maxlength: [50, '도구 이름은 50자를 초과할 수 없습니다.'],
    },

    description: {
      type: String,
      required: true,
      maxlength: [500, '설명은 500자를 초과할 수 없습니다.'],
    },

    category: {
      type: String,
      required: true,
      enum: {
        values: ['search', 'code', 'file', 'image', 'web', 'custom'],
        message: '{VALUE}는 유효하지 않은 카테고리입니다.',
      },
    },

    enabled: {
      type: Boolean,
      default: true,
    },

    // API 설정
    apiUrl: {
      type: String,
      required: true,
      validate: {
        validator: function (v) {
          // URL 형식 검증
          try {
            new URL(v);
            return true;
          } catch (err) {
            return false;
          }
        },
        message: '유효한 URL 형식이 아닙니다.',
      },
    },

    method: {
      type: String,
      required: true,
      enum: ['GET', 'POST', 'PUT', 'DELETE'],
      default: 'POST',
    },

    headers: {
      type: Map,
      of: String,
      default: new Map(),
    },

    // 파라미터 정의
    parameters: {
      type: [toolParameterSchema],
      default: [],
      validate: {
        validator: function (params) {
          // 파라미터 이름 중복 검사
          const names = params.map((p) => p.name);
          return names.length === new Set(names).size;
        },
        message: '파라미터 이름이 중복되었습니다.',
      },
    },

    // 추가 설정
    config: {
      timeout: {
        type: Number,
        default: 30000, // 30초
        min: [1000, '타임아웃은 최소 1초 이상이어야 합니다.'],
        max: [300000, '타임아웃은 5분을 초과할 수 없습니다.'],
      },
      retryCount: {
        type: Number,
        default: 3,
        min: 0,
        max: 10,
      },
      rateLimit: {
        requests: {
          type: Number,
          default: 100,
        },
        windowMs: {
          type: Number,
          default: 60000, // 1분
        },
      },
    },

    // 사용 통계
    stats: {
      totalCalls: {
        type: Number,
        default: 0,
      },
      successfulCalls: {
        type: Number,
        default: 0,
      },
      failedCalls: {
        type: Number,
        default: 0,
      },
      averageResponseTime: {
        type: Number,
        default: 0,
      },
      lastUsedAt: Date,
    },

    // 메타데이터
    metadata: {
      version: {
        type: String,
        default: '1.0.0',
      },
      tags: [
        {
          type: String,
          lowercase: true,
          trim: true,
        },
      ],
      examples: [
        {
          input: mongoose.Schema.Types.Mixed,
          output: mongoose.Schema.Types.Mixed,
          description: String,
        },
      ],
    },
  },
  {
    timestamps: true,
  }
);

// 인덱스
toolSchema.index({ name: 1 });
toolSchema.index({ category: 1, enabled: 1 });
toolSchema.index({ 'metadata.tags': 1 });
toolSchema.index({ createdAt: -1 });

// 가상 필드
toolSchema.virtual('successRate').get(function () {
  if (this.stats.totalCalls === 0) return 0;
  return ((this.stats.successfulCalls / this.stats.totalCalls) * 100).toFixed(
    2
  );
});

// 인스턴스 메서드

// 도구 호출 통계 업데이트
toolSchema.methods.updateStats = function (success, responseTime) {
  this.stats.totalCalls++;
  if (success) {
    this.stats.successfulCalls++;
  } else {
    this.stats.failedCalls++;
  }

  // 평균 응답 시간 계산
  if (responseTime && success) {
    const prevAvg = this.stats.averageResponseTime || 0;
    const prevCount = this.stats.successfulCalls - 1;
    this.stats.averageResponseTime =
      (prevAvg * prevCount + responseTime) / this.stats.successfulCalls;
  }

  this.stats.lastUsedAt = new Date();
};

// 파라미터 검증
toolSchema.methods.validateParameters = function (input) {
  const errors = [];

  const validateParam = (param, value, path = '') => {
    const fullPath = path ? `${path}.${param.name}` : param.name;

    // 필수 파라미터 검사
    if (param.required && (value === undefined || value === null)) {
      errors.push(`필수 파라미터 '${fullPath}'가 누락되었습니다.`);
      return;
    }

    // 값이 없으면 추가 검증 생략
    if (value === undefined || value === null) return;

    // 타입 검증
    switch (param.type) {
      case 'string':
        if (typeof value !== 'string') {
          errors.push(`'${fullPath}'는 문자열이어야 합니다.`);
        }
        break;

      case 'number':
        if (typeof value !== 'number' || isNaN(value)) {
          errors.push(`'${fullPath}'는 숫자여야 합니다.`);
        }
        break;

      case 'boolean':
        if (typeof value !== 'boolean') {
          errors.push(`'${fullPath}'는 불리언이어야 합니다.`);
        }
        break;

      case 'object':
        if (typeof value !== 'object' || Array.isArray(value)) {
          errors.push(`'${fullPath}'는 객체여야 합니다.`);
        } else if (param.properties && param.properties.length > 0) {
          // 중첩된 속성 검증
          param.properties.forEach((prop) => {
            validateParam(prop, value[prop.name], fullPath);
          });
        }
        break;

      case 'array':
        if (!Array.isArray(value)) {
          errors.push(`'${fullPath}'는 배열이어야 합니다.`);
        } else if (param.items) {
          // 배열 아이템 검증
          value.forEach((item, index) => {
            if (param.items.type === 'object' && param.items.properties) {
              param.items.properties.forEach((prop) => {
                validateParam(prop, item[prop.name], `${fullPath}[${index}]`);
              });
            }
          });
        }
        break;
    }
  };

  // 모든 파라미터 검증
  this.parameters.forEach((param) => {
    validateParam(param, input[param.name]);
  });

  return errors;
};

// API 호출을 위한 요청 생성
toolSchema.methods.buildRequest = function (input) {
  // 파라미터 검증
  const errors = this.validateParameters(input);
  if (errors.length > 0) {
    throw new Error(`파라미터 검증 실패: ${errors.join(', ')}`);
  }

  // 기본값 적용
  const processedInput = {};
  this.parameters.forEach((param) => {
    if (input[param.name] !== undefined) {
      processedInput[param.name] = input[param.name];
    } else if (param.defaultValue !== undefined) {
      processedInput[param.name] = param.defaultValue;
    }
  });

  // 요청 객체 생성
  const request = {
    url: this.apiUrl,
    method: this.method,
    headers: Object.fromEntries(this.headers),
    timeout: this.config.timeout,
  };

  // 메소드에 따른 데이터 처리
  if (this.method === 'GET') {
    // GET 요청은 쿼리 파라미터로
    const params = new URLSearchParams();
    Object.entries(processedInput).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        params.append(key, value.toString());
      }
    });
    if (params.toString()) {
      request.url += `?${params.toString()}`;
    }
  } else {
    // 다른 메소드는 body로
    request.data = processedInput;
  }

  return request;
};

// 저장 전 미들웨어
toolSchema.pre('save', function (next) {
  // headers를 Map으로 변환
  if (this.headers && !(this.headers instanceof Map)) {
    this.headers = new Map(Object.entries(this.headers));
  }

  next();
});

// JSON 변환 설정
toolSchema.set('toJSON', {
  transform: function (doc, ret) {
    delete ret.__v;
    // Map을 객체로 변환
    if (ret.headers instanceof Map) {
      ret.headers = Object.fromEntries(ret.headers);
    }
    return ret;
  },
});

const Tool = mongoose.model('Tool', toolSchema);

export default Tool;
