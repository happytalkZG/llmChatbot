import express from 'express';
import { body, validationResult } from 'express-validator';
import * as toolController from '../controllers/tool.controller.js';

const router = express.Router();

// 유효성 검사 미들웨어
const validateTool = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('도구 이름은 2-50자 사이여야 합니다.'),
  body('description')
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('설명은 1-500자 사이여야 합니다.'),
  body('category')
    .isIn(['search', 'code', 'file', 'image', 'web', 'custom'])
    .withMessage('유효하지 않은 카테고리입니다.'),
  body('apiUrl').custom((value) => {
    try {
      const url = new URL(value);
      // localhost와 일반 URL 모두 허용
      return true;
    } catch (err) {
      throw new Error('유효한 URL이 아닙니다.');
    }
  }),
  body('method')
    .isIn(['GET', 'POST', 'PUT', 'DELETE'])
    .withMessage('유효하지 않은 HTTP 메소드입니다.'),
  body('parameters')
    .optional()
    .isArray()
    .withMessage('parameters는 배열이어야 합니다.'),
  body('parameters.*.name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('파라미터 이름은 필수입니다.'),
  body('parameters.*.type')
    .optional()
    .isIn(['string', 'number', 'boolean', 'object', 'array'])
    .withMessage('유효하지 않은 파라미터 타입입니다.'),
  body('parameters.*.required')
    .optional()
    .isBoolean()
    .withMessage('required는 불리언이어야 합니다.'),
];

const validateToolUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('도구 이름은 2-50자 사이여야 합니다.'),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('설명은 1-500자 사이여야 합니다.'),
  body('category')
    .optional()
    .isIn(['search', 'code', 'file', 'image', 'web', 'custom'])
    .withMessage('유효하지 않은 카테고리입니다.'),
  body('apiUrl')
    .optional()
    .custom((value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        // localhost와 일반 URL 모두 허용
        return true;
      } catch (err) {
        throw new Error('유효한 URL이 아닙니다.');
      }
    }),
  body('method')
    .optional()
    .isIn(['GET', 'POST', 'PUT', 'DELETE'])
    .withMessage('유효하지 않은 HTTP 메소드입니다.'),
  body('enabled')
    .optional()
    .isBoolean()
    .withMessage('enabled는 불리언이어야 합니다.'),
];

// 오류 처리
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// GET /api/tools - 도구 목록 조회
router.get('/', toolController.getTools);

// GET /api/tools/:id - 특정 도구 조회
router.get('/:id', toolController.getTool);

// POST /api/tools - 새 도구 생성
router.post(
  '/',
  validateTool,
  handleValidationErrors,
  toolController.createTool
);

// PUT /api/tools/:id - 도구 수정
router.put(
  '/:id',
  validateToolUpdate,
  handleValidationErrors,
  toolController.updateTool
);

// DELETE /api/tools/:id - 도구 삭제
router.delete('/:id', toolController.deleteTool);

// GET /api/tools/:id/format - 도구를 언어모델 형식으로 변환
router.get('/:id/format', toolController.formatToolForLLM);

// GET /api/tools/format/batch - 여러 도구를 언어모델 형식으로 변환
router.get('/format/batch', toolController.formatToolsForLLM);

export default router;
