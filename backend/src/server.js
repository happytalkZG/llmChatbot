import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import http from 'http';

import routes from './routes/index.js';
import errorHandler from './middleware/errorHandler.js';
import { connectDB, disconnectDB } from './config/database.js';
import milvusConnection from './config/milvus.js';
import wsServer from './config/websocket.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// 보안 미들웨어
app.use(helmet());

// CORS 설정
app.use(
  cors({
    // origin: process.env.CORS_ORIGIN || '*',
    // credentials: true
  })
);

// 압축 미들웨어
app.use(compression());

// 로깅 미들웨어
app.use(morgan('combined'));

// 바디 파싱 미들웨어
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 정적 파일 제공
app.use(express.static('public'));

// 요청 속도 제한
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15분
  max: 100, // 각 IP당 windowMs 동안 100개 요청으로 제한
  message: 'Too many requests from this IP, please try again later.',
});
app.use('/api/', limiter);

// 헬스 체크 엔드포인트
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// API 라우트
app.use('/api', routes);

// 404 핸들러
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested resource does not exist',
    path: req.originalUrl,
  });
});

// 전역 오류 핸들러
app.use(errorHandler);

// HTTP 서버 생성
const server = http.createServer(app);

// WebSocket 서버 초기화
wsServer.initialize(server);

// 데이터베이스 연결과 함께 서버 시작
const startServer = async () => {
  try {
    // MongoDB 연결
    await connectDB();

    // 모델 초기화 (순환 참조 방지를 위해 DB 연결 후 로드)
    await import('./models/index.js');

    // Milvus 연결 (실패해도 서버는 계속 실행)
    await milvusConnection.connect();

    // 벡터 컬렉션 초기화
    const { initializeCollection } = await import('./utils/vectorUtils.js');
    // await initializeCollection('embeddings', 384);
    await initializeCollection(
      process.env.VECTOR_COLLECTION_NAME,
      process.env.VECTOR_DIMENSION
    );

    // 리스닝 시작
    server.listen(PORT, () => {
      console.log(`🚀 Server is running on port ${PORT}`);
      console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🔗 Health check: http://localhost:${PORT}/health`);
      console.log(`🔌 WebSocket endpoint: ws://localhost:${PORT}/ws`);
      console.log(`📚 API documentation: http://localhost:${PORT}/api`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

// 우아한 종료
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

async function gracefulShutdown() {
  console.log('\n📍 Graceful shutdown initiated...');

  // 서버 종료
  server.close(async () => {
    console.log('✅ HTTP server closed');

    // 데이터베이스 연결 종료
    await disconnectDB();

    // Milvus 연결 종료
    await milvusConnection.disconnect();

    // 프로세스 종료
    process.exit(0);
  });

  // 10초 후 강제 종료
  setTimeout(() => {
    console.error(
      '❌ Could not close connections in time, forcefully shutting down'
    );
    process.exit(1);
  }, 10000);
}

// 서버 시작
startServer();

export { app, server };
