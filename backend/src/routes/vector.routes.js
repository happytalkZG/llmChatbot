import express from 'express';
import milvusConnection from '../config/milvus.js';

const router = express.Router();

// GET /api/vectors/health - Milvus 연결 상태 확인
router.get('/health', async (req, res) => {
  try {
    const isConnected = milvusConnection.isConnected;
    const health = {
      milvus: {
        connected: isConnected,
        status: isConnected ? 'healthy' : 'disconnected',
      },
    };

    if (isConnected) {
      try {
        const collections = await milvusConnection.listCollections();
        health.milvus.collections = collections.collection_names || [];
      } catch (error) {
        health.milvus.error = error.message;
      }
    }

    res.json(health);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
