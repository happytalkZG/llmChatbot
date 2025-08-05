import express from 'express';
import * as ragController from '../controllers/rag.controller.js';

const router = express.Router();

// RAG 문서 생성
router.post('/documents', ragController.createDocument);

// RAG 문서 목록 조회 (페이지네이션, 카테고리 필터링 지원)
router.get('/documents', ragController.getDocuments);

// RAG 문서 수정
router.put('/documents/:id', ragController.updateDocument);

// RAG 문서 삭제
router.delete('/documents/:id', ragController.deleteDocument);

// RAG 검색 (청크 기반 의미 검색)
router.post('/search', ragController.searchDocuments);

export default router;
