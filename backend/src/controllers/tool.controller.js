import toolService from '../services/toolService.js';

// 도구 목록 조회
export const getTools = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      category,
      enabled,
      search,
      sortBy = 'name',
      sortOrder = 'asc',
    } = req.query;

    const result = await toolService.getTools({
      page: parseInt(page),
      limit: parseInt(limit),
      category,
      enabled: enabled === undefined ? undefined : enabled === 'true',
      search,
      sortBy,
      sortOrder,
    });

    res.json({
      tools: result.tools,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: result.total,
        pages: Math.ceil(result.total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
};

// 특정 도구 조회
export const getTool = async (req, res, next) => {
  try {
    const { id } = req.params;

    const tool = await toolService.getTool(id);

    res.json({ tool });
  } catch (error) {
    if (error.message === '도구를 찾을 수 없습니다.') {
      res.status(404).json({ error: error.message });
    } else {
      next(error);
    }
  }
};

// 새 도구 생성
export const createTool = async (req, res, next) => {
  try {
    const tool = await toolService.createTool(req.body);

    res.status(201).json({
      message: '도구가 성공적으로 생성되었습니다.',
      tool,
    });
  } catch (error) {
    if (error.message === '이미 존재하는 도구 이름입니다.') {
      res.status(409).json({ error: error.message });
    } else {
      next(error);
    }
  }
};

// 도구 수정
export const updateTool = async (req, res, next) => {
  try {
    const { id } = req.params;

    const tool = await toolService.updateTool(id, req.body);

    res.json({
      message: '도구가 성공적으로 수정되었습니다.',
      tool,
    });
  } catch (error) {
    if (error.message === '도구를 찾을 수 없습니다.') {
      res.status(404).json({ error: error.message });
    } else if (error.message === '이미 존재하는 도구 이름입니다.') {
      res.status(409).json({ error: error.message });
    } else {
      next(error);
    }
  }
};

// 도구 삭제
export const deleteTool = async (req, res, next) => {
  try {
    const { id } = req.params;

    await toolService.deleteById(id);

    res.json({
      message: '도구가 성공적으로 삭제되었습니다.',
      toolId: id,
    });
  } catch (error) {
    next(error);
  }
};

// 도구를 언어모델 형식으로 변환
export const formatToolForLLM = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { format = 'openai' } = req.query;

    const formattedTool = await toolService.formatToolForLLM(id, format);

    res.json({
      format,
      tool: formattedTool,
    });
  } catch (error) {
    if (error.message === '도구를 찾을 수 없습니다.') {
      res.status(404).json({ error: error.message });
    } else if (error.message.includes('지원하지 않는 형식')) {
      res.status(400).json({ error: error.message });
    } else {
      next(error);
    }
  }
};

// 여러 도구를 언어모델 형식으로 변환
export const formatToolsForLLM = async (req, res, next) => {
  try {
    const { format = 'openai', category, limit = 20 } = req.query;

    const params = {
      page: 1,
      limit: parseInt(limit),
      enabled: true,
    };

    if (category) {
      params.category = category;
    }

    const formattedTools = await toolService.formatToolsForLLM(params, format);

    res.json({
      format,
      tools: formattedTools,
    });
  } catch (error) {
    if (error.message.includes('지원하지 않는 형식')) {
      res.status(400).json({ error: error.message });
    } else {
      next(error);
    }
  }
};
