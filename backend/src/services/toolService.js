import Tool from '../models/Tool.js';
import axios from 'axios';
import mongoose from 'mongoose';
import {
  formatToolForGemini,
  formatToolAsJsonSchema,
  formatToolAsText,
  formatToolsBatch,
  formatToolResult,
} from '../utils/toolFormatter.js';

class ToolService {
  constructor() {
    this.executionCache = new Map();
    this.rateLimiters = new Map();
  }

  /**
   * 도구 실행
   * @param {string} toolId - 도구 ID
   * @param {Object} input - 입력 파라미터
   * @returns {Promise<Object>} 실행 결과
   */
  async executeTool(toolId, input) {
    const startTime = Date.now();

    try {
      const tool = await Tool.findById(toolId);

      if (!tool) {
        throw new Error('도구를 찾을 수 없습니다.');
      }

      if (!tool.enabled) {
        throw new Error('비활성화된 도구입니다.');
      }

      // 요청 생성
      const request = tool.buildRequest(input);

      // 캐시 확인
      const cacheKey = this.getCacheKey(toolId, input);
      if (this.executionCache.has(cacheKey)) {
        const cached = this.executionCache.get(cacheKey);
        if (Date.now() - cached.timestamp < 60000) {
          // 1분 캐시
          return cached.result;
        }
      }

      // API 호출 실행
      const result = await this.makeApiCall(request, tool.config);

      // 통계 업데이트
      const responseTime = Date.now() - startTime;
      await tool.updateStats(true, responseTime);
      await tool.save();

      // 결과 캐싱
      this.executionCache.set(cacheKey, {
        result,
        timestamp: Date.now(),
      });

      return {
        success: true,
        data: result,
        tool: {
          id: tool._id,
          name: tool.name,
          category: tool.category,
        },
        execution: {
          responseTime,
          timestamp: new Date(),
        },
      };
    } catch (error) {
      // 실패 통계 업데이트
      try {
        const Tool = mongoose.model('Tool');
        const tool = await Tool.findById(toolId);
        if (tool) {
          await tool.updateStats(false, Date.now() - startTime);
          await tool.save();
        }
      } catch (updateError) {
        console.error('통계 업데이트 실패:', updateError);
      }

      throw error;
    }
  }

  /**
   * API 호출 실행
   * @param {Object} request - 요청 객체
   * @param {Object} config - 도구 설정
   * @returns {Promise<Object>} API 응답
   */
  async makeApiCall(request, config) {
    const axiosConfig = {
      url: request.url,
      method: request.method,
      headers: request.headers || {},
      timeout: config.timeout || 30000,
    };

    if (request.data) {
      axiosConfig.data = request.data;
    }

    // 재시도 로직
    let lastError;
    for (let i = 0; i <= (config.retryCount || 3); i++) {
      try {
        const response = await axios(axiosConfig);
        return response.data;
      } catch (error) {
        lastError = error;

        // 재시도하지 않을 에러
        if (error.response && error.response.status < 500) {
          throw new Error(
            `API 에러: ${error.response.status} - ${
              error.response.data?.message || error.message
            }`
          );
        }

        // 마지막 시도가 아니면 대기
        if (i < config.retryCount) {
          await this.delay(Math.min(1000 * Math.pow(2, i), 10000)); // 지수 백오프
        }
      }
    }

    throw new Error(`API 호출 실패: ${lastError.message}`);
  }

  /**
   * 캐시 키 생성
   * @param {string} toolId - 도구 ID
   * @param {Object} input - 입력 파라미터
   * @returns {string} 캐시 키
   */
  getCacheKey(toolId, input) {
    return `${toolId}:${JSON.stringify(input)}`;
  }

  /**
   * 도구 검색
   * @param {string} query - 검색어
   * @param {Object} filters - 필터 옵션
   * @returns {Promise<Array>} 검색 결과
   */
  async searchToolsByName(name) {
    const Tool = mongoose.model('Tool');

    const tools = await Tool.findOne({ name }).lean();
    return tools;
  }

  /**
   * 도구 추천
   * @param {string} context - 사용 컨텍스트
   * @returns {Promise<Array>} 추천 도구 목록
   */
  async recommendTools(context) {
    // 컨텍스트 기반 카테고리 매핑
    const categoryMap = {
      search: ['search', 'web'],
      development: ['code', 'file'],
      content: ['image', 'web'],
      analysis: ['search', 'custom'],
    };

    const categories = categoryMap[context] || ['custom'];

    // 인기 도구 추천
    const tools = await Tool.find({
      enabled: true,
      category: { $in: categories },
    })
      .sort({ 'stats.successfulCalls': -1 })
      .limit(5)
      .select('name description category stats');

    return tools;
  }

  /**
   * 도구 체인 실행
   * @param {Array} toolChain - 도구 체인 설정
   * @param {Object} initialInput - 초기 입력
   * @returns {Promise<Array>} 실행 결과 배열
   */
  async executeToolChain(toolChain, initialInput) {
    const results = [];
    let currentInput = initialInput;

    for (const step of toolChain) {
      try {
        // 이전 결과를 현재 입력에 매핑
        if (step.inputMapping) {
          currentInput = this.mapInput(
            currentInput,
            results,
            step.inputMapping
          );
        } else if (results.length > 0) {
          // 기본적으로 이전 결과를 입력으로 사용
          currentInput = results[results.length - 1].data;
        }

        // 도구 실행
        const result = await this.executeTool(step.toolId, currentInput);

        results.push({
          step: step.name || `Step ${results.length + 1}`,
          toolId: step.toolId,
          input: currentInput,
          output: result.data,
          success: true,
          timestamp: new Date(),
        });
      } catch (error) {
        results.push({
          step: step.name || `Step ${results.length + 1}`,
          toolId: step.toolId,
          input: currentInput,
          error: error.message,
          success: false,
          timestamp: new Date(),
        });

        // 오류 발생 시 체인 중단 옵션
        if (step.stopOnError !== false) {
          break;
        }
      }
    }

    return results;
  }

  /**
   * 입력 매핑
   * @param {Object} currentInput - 현재 입력
   * @param {Array} previousResults - 이전 결과들
   * @param {Object} mapping - 매핑 설정
   * @returns {Object} 매핑된 입력
   */
  mapInput(currentInput, previousResults, mapping) {
    const mapped = {};

    Object.entries(mapping).forEach(([key, source]) => {
      if (typeof source === 'string') {
        // 단순 매핑
        if (source.startsWith('$')) {
          // 이전 결과에서 가져오기
          const [stepIndex, ...path] = source.substring(1).split('.');
          const step = previousResults[parseInt(stepIndex)];
          if (step && step.success) {
            mapped[key] = this.getValueByPath(step.output, path);
          }
        } else {
          // 현재 입력에서 가져오기
          mapped[key] = currentInput[source];
        }
      } else if (typeof source === 'object') {
        // 복잡한 매핑
        mapped[key] = source.value || source.default;
      }
    });

    return mapped;
  }

  /**
   * 경로로 값 가져오기
   * @param {Object} obj - 객체
   * @param {Array} path - 경로 배열
   * @returns {any} 값
   */
  getValueByPath(obj, path) {
    return path.reduce((current, key) => current?.[key], obj);
  }

  /**
   * 지연 함수
   * @param {number} ms - 밀리초
   * @returns {Promise<void>}
   */
  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 캐시 정리
   */
  clearCache() {
    this.executionCache.clear();
    this.rateLimiters.clear();
  }

  /**
   * 도구 목록 조회
   * @param {Object} params - 조회 파라미터
   * @returns {Promise<Object>} 도구 목록과 총 개수
   */
  async getTools(params) {
    const {
      page = 1,
      limit = 20,
      category,
      enabled,
      search,
      sortBy = 'name',
      sortOrder = 'asc',
    } = params;

    // 쿼리 조건 구성
    const queryConditions = {};

    if (category) {
      queryConditions.category = category;
    }

    if (enabled !== undefined) {
      queryConditions.enabled = enabled;
    }

    if (search) {
      queryConditions.$and = [
        {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { description: { $regex: search, $options: 'i' } },
            { 'metadata.tags': { $regex: search, $options: 'i' } },
          ],
        },
      ];
    }

    const skip = (page - 1) * limit;
    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [tools, total] = await Promise.all([
      Tool.find(queryConditions)
        .sort(sort)
        .limit(limit)
        .skip(skip)
        .select('-headers -config.rateLimit'),
      Tool.countDocuments(queryConditions),
    ]);

    return { tools, total };
  }

  /**
   * 단일 도구 조회
   * @param {string} id - 도구 ID
   * @returns {Promise<Object>} 도구 정보
   */
  async getTool(id) {
    const tool = await Tool.findById(id).populate(
      'metadata.author',
      'name email'
    );

    if (!tool) {
      throw new Error('도구를 찾을 수 없습니다.');
    }

    return tool;
  }

  /**
   * 도구 생성
   * @param {Object} toolData - 도구 데이터
   * @returns {Promise<Object>} 생성된 도구
   */
  async createTool(toolData) {
    const {
      name,
      description,
      category,
      apiUrl,
      method,
      headers,
      parameters,
      config,
      permissions,
      metadata,
    } = toolData;

    // 중복 이름 확인
    const existingTool = await Tool.findOne({ name });
    if (existingTool) {
      throw new Error('이미 존재하는 도구 이름입니다.');
    }

    // 새 도구 생성
    const tool = new Tool({
      name,
      description,
      category,
      apiUrl,
      method,
      headers: headers || {},
      parameters: parameters || [],
      config: config || {},
      permissions: permissions || {},
      metadata: metadata || {},
    });

    await tool.save();
    return tool;
  }

  /**
   * 도구 수정
   * @param {string} id - 도구 ID
   * @param {Object} updates - 수정 내용
   * @returns {Promise<Object>} 수정된 도구
   */
  async updateTool(id, updates) {
    const tool = await Tool.findById(id);

    if (!tool) {
      throw new Error('도구를 찾을 수 없습니다.');
    }

    // 이름 변경 시 중복 확인
    if (updates.name && updates.name !== tool.name) {
      const existingTool = await Tool.findOne({ name: updates.name });
      if (existingTool) {
        throw new Error('이미 존재하는 도구 이름입니다.');
      }
    }

    // 업데이트 적용
    Object.keys(updates).forEach((key) => {
      if (key !== '_id' && key !== 'stats' && key !== 'createdAt') {
        tool[key] = updates[key];
      }
    });

    // 메타데이터 버전 업데이트
    if (tool.metadata.version) {
      const [major, minor, patch] = tool.metadata.version
        .split('.')
        .map(Number);
      tool.metadata.version = `${major}.${minor}.${patch + 1}`;
    }

    await tool.save();
    return tool;
  }

  /**
   * 도구 소프트 삭제
   * @param {string} id - 도구 ID
   * @returns {Promise<void>}
   */
  async deleteById(id) {
    const tool = await Tool.deleteOne({ _id: id });
  }

  /**
   * 도구를 언어모델 형식으로 변환
   * @param {string} toolId - 도구 ID
   * @param {string} format - 변환 형식 ('gemini', 'jsonschema', 'text')
   * @returns {Promise<Object>} 변환된 도구 정의
   */
  async formatToolForLLM(toolId, format = 'gemini') {
    const tool = await Tool.findById(toolId);

    if (!tool) {
      throw new Error('도구를 찾을 수 없습니다.');
    }

    switch (format) {
      case 'gemini':
        return formatToolForGemini(tool);
      case 'jsonschema':
        return formatToolAsJsonSchema(tool);
      case 'text':
        return formatToolAsText(tool);
      default:
        throw new Error(`지원하지 않는 형식입니다: ${format}`);
    }
  }

  /**
   * 여러 도구를 언어모델 형식으로 변환
   * @param {Object} params - 조회 파라미터
   * @param {string} format - 변환 형식
   * @returns {Promise<Array|string>} 변환된 도구 목록
   */
  async formatToolsForLLM(params, format = 'gemini') {
    const { tools } = await this.getTools(params);
    return formatToolsBatch(tools, format);
  }

  /**
   * 카테고리별 도구를 언어모델 형식으로 변환
   * @param {string} category - 카테고리
   * @param {string} format - 변환 형식
   * @returns {Promise<Array|string>} 변환된 도구 목록
   */
  async formatCategoryToolsForLLM(category, format = 'gemini') {
    const tools = await Tool.findByCategory(category);
    return formatToolsBatch(tools, format);
  }

  /**
   * 도구 실행 및 결과 포맷팅
   * @param {string} toolId - 도구 ID
   * @param {Object} input - 입력 파라미터
   * @returns {Promise<Object>} 포맷된 실행 결과
   */
  async executeAndFormatTool(toolId, input) {
    const result = await this.executeTool(toolId, input);
    const tool = await Tool.findById(toolId);
    return formatToolResult(tool, result);
  }

  async deleteTool(_id) {
    return Tool.deleteOne({ _id });
  }
}

// 싱글톤 인스턴스 생성
const toolService = new ToolService();

export default toolService;
