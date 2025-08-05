import express from 'express';
import wsServer from '../config/websocket.js';

const router = express.Router();

// GET /api/ws-info - WebSocket 정보 조회
router.get('/', (req, res) => {
  res.json({
    endpoint: 'ws://localhost:3000/ws',
    protocol: 'WebSocket',
    supportedMessageTypes: ['ping', 'broadcast', 'private'],
    connectedClients: wsServer.getClientCount(),
    status: 'active'
  });
});

// GET /api/ws-info/clients - 연결된 클라이언트 조회
router.get('/clients', (req, res) => {
  res.json({
    clients: wsServer.getClients(),
    total: wsServer.getClientCount()
  });
});

// POST /api/ws-info/broadcast - 브로드캐스트 메시지 전송
router.post('/broadcast', (req, res) => {
  const { message } = req.body;
  
  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  wsServer.sendToAll(message);
  res.json({
    message: 'Broadcast sent successfully',
    recipients: wsServer.getClientCount()
  });
});

// POST /api/ws-info/send/:clientId - 특정 클라이언트에게 메시지 전송
router.post('/send/:clientId', (req, res) => {
  const { clientId } = req.params;
  const { message } = req.body;
  
  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  const sent = wsServer.sendToClient(clientId, message);
  
  if (sent) {
    res.json({
      message: 'Message sent successfully',
      clientId
    });
  } else {
    res.status(404).json({
      error: 'Client not found or disconnected',
      clientId
    });
  }
});

export default router;