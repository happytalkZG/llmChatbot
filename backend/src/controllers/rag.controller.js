import * as ragService from '../services/ragService.js';

// RAG 문서 생성
export const createDocument = async (req, res, next) => {
  try {
    const document = await ragService.createDocument(req.body);

    res.status(201).json({
      success: true,
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

// RAG 문서 목록 조회
export const getDocuments = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const result = await ragService.getDocuments({
      page: parseInt(page),
      limit: parseInt(limit),
    });

    res.json({
      success: true,
      data: result.documents,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
};

// RAG 문서 단일 조회
export const getDocument = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const document = await ragService.getDocument(id, userId);

    if (!document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found',
      });
    }

    res.json({
      success: true,
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

// RAG 문서 수정
export const updateDocument = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { category, content } = req.body;
    const userId = req.user.id;

    const document = await ragService.updateDocument(id, {
      category,
      content,
      userId,
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found',
      });
    }

    res.json({
      success: true,
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

// RAG 문서 삭제
export const deleteDocument = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await ragService.deleteDocument(id);

    if (!result) {
      return res.status(404).json({
        success: false,
        error: 'Document not found',
      });
    }

    res.json({
      success: true,
      message: 'Document deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

// RAG 검색 (청크 기반 의미 검색)
export const searchDocuments = async (req, res, next) => {
  try {
    const { query, category, limit = 10 } = req.body;

    const results = await ragService.searchDocuments({
      query,
      category,
      limit: parseInt(limit),
    });

    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    next(error);
  }
};

// 카테고리 목록 조회
export const getCategories = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const categories = await ragService.getCategories(userId);

    res.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};
