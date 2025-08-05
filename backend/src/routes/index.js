import express from 'express';
import wsRoutes from './websocket.routes.js';
import vectorRoutes from './vector.routes.js';
import conversationRoutes from './conversation.routes.js';
import toolRoutes from './tool.routes.js';
import ragRoutes from './rag.routes.js';
import weatherRoutes from './weather.routes.js';

const router = express.Router();

// 라우트 마운트
router.use('/ws-info', wsRoutes);
router.use('/vectors', vectorRoutes);
router.use('/conversations', conversationRoutes);
router.use('/tools', toolRoutes);
router.use('/rag', ragRoutes);
router.use('/weather', weatherRoutes);

// API 루트 엔드포인트
router.get('/', (req, res) => {
  res.json({
    message: 'Express API Server',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      users: '/api/users',
      conversations: '/api/conversations (LLM 챗봇 대화)',
      tools: '/api/tools (LLM 도구 관리)',
      rag: '/api/rag (RAG 문서 관리)',
      vectors: '/api/vectors',
      weather: '/api/weather (날씨 정보)',
      websocket: 'ws://localhost:3001/ws',
      websocketInfo: '/api/ws-info',
    },
  });
});

export default router;
