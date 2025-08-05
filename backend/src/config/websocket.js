import { WebSocketServer as WSServer } from 'ws';
import { LlmService } from '../services/llmService.js';
import toolService from '../services/toolService.js';

// WebSocket 상태 상수
const WS_READY_STATE = {
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3,
};

// 설정 상수
const CONFIG = {
  HEARTBEAT_INTERVAL: 30000, // 30초
  MAX_PAYLOAD_SIZE: 10 * 1024 * 1024, // 10MB
  WS_PATH: '/ws',
};

// 메시지 타입 상수
const MESSAGE_TYPE = {
  // 연결 관련
  CONNECTION: 'connection',
  PING: 'ping',
  PONG: 'pong',
  ERROR: 'error',
  ECHO: 'echo',

  // 메시징
  BROADCAST: 'broadcast',
  PRIVATE: 'private',
  SERVER: 'server',

  // 룸 관련
  JOIN_ROOM: 'join_room',
  LEAVE_ROOM: 'leave_room',
  ROOM_MESSAGE: 'room_message',
  ROOM_JOINED: 'room_joined',
  ROOM_LEFT: 'room_left',
  USER_JOINED_ROOM: 'user_joined_room',
  USER_LEFT_ROOM: 'user_left_room',

  // AI 챗 관련
  CHAT: 'chat',
  JOIN: 'join',
  CHAT_RECEIVED: 'chat_received',
  CHAT_ERROR: 'chat_error',
  AI_RESPONSE: 'ai_response',
  CONVERSATION_JOINED: 'conversation_joined',
};

class WebSocketServer {
  constructor() {
    this.wss = null;
    this.clients = new Map();
    this.rooms = new Map(); // roomId -> clientId의 Set
  }

  initialize(server) {
    this.wss = new WSServer({
      server,
      path: CONFIG.WS_PATH,
      // 클라이언트 추적 활성화
      clientTracking: true,
      // 최대 페이로드 크기
      maxPayload: CONFIG.MAX_PAYLOAD_SIZE,
      perMessageDeflate: {
        zlibDeflateOptions: {
          chunkSize: 1024,
          memLevel: 7,
          level: 3,
        },
        zlibInflateOptions: {
          chunkSize: 10 * 1024,
        },
        clientNoContextTakeover: true,
        serverNoContextTakeover: true,
        serverMaxWindowBits: 10,
        concurrencyLimit: 10,
        threshold: 1024,
      },
    });

    this.setupEventHandlers();
    console.log('🔌 WebSocket server initialized');
  }

  setupEventHandlers() {
    this.wss.on('connection', (ws, req) => {
      const clientId = this.generateClientId();
      this.clients.set(clientId, {
        ws,
        ip: req.socket.remoteAddress,
        isAlive: true, // 하트비트용 초기값 설정
      });

      console.log(
        `✅ New WebSocket connection: ${clientId} from ${req.socket.remoteAddress}`
      );

      // 연결 확인 메시지 전송
      ws.send(
        JSON.stringify({
          type: MESSAGE_TYPE.CONNECTION,
          status: 'connected',
          clientId,
          message: 'Successfully connected to WebSocket server',
        })
      );

      // 수신 메시지 처리
      ws.on('message', (data) => {
        try {
          // 메시지 수신 로그는 handleMessage에서 처리
          const message = JSON.parse(data.toString());
          this.handleMessage(clientId, message);
        } catch (error) {
          console.error('Invalid message format:', error);
          ws.send(
            JSON.stringify({
              type: MESSAGE_TYPE.ERROR,
              message: 'Invalid message format. Please send JSON.',
            })
          );
        }
      });

      // 하트비트를 위한 pong 처리
      ws.on('pong', () => {
        const client = this.clients.get(clientId);
        if (client) {
          client.isAlive = true;
        }
      });

      // 클라이언트 연결 해제 처리
      ws.on('close', (code, reason) => {
        const closeReason = reason ? reason.toString() : 'No reason provided';
        console.log(
          `❌ Client disconnected: ${clientId}, Code: ${code}, Reason: ${closeReason}`
        );

        // WebSocket close codes 설명
        const codeExplanations = {
          1000: 'Normal closure',
          1001: 'Going away (page closed/refresh)',
          1002: 'Protocol error',
          1003: 'Unsupported data',
          1004: 'Reserved',
          1005: 'No status code (abnormal closure)',
          1006: 'Abnormal closure (network error)',
          1007: 'Invalid frame payload data',
          1008: 'Policy violation',
          1009: 'Message too big',
          1010: 'Mandatory extension',
          1011: 'Internal server error',
          1015: 'TLS handshake failure',
        };

        console.log(`Close reason: ${codeExplanations[code] || 'Unknown'}`);

        this.removeFromAllRooms(clientId);
        this.clients.delete(clientId);
      });

      // 오류 처리
      ws.on('error', (error) => {
        console.error(`WebSocket error for client ${clientId}:`, error);
        console.error('Error details:', {
          code: error.code,
          message: error.message,
          stack: error.stack,
        });

        // 클라이언트에게 에러 알림
        try {
          if (ws.readyState === WS_READY_STATE.OPEN) {
            ws.send(
              JSON.stringify({
                type: MESSAGE_TYPE.ERROR,
                message: 'Server error occurred',
                timestamp: new Date().toISOString(),
              })
            );
          }
        } catch (sendError) {
          console.error('Failed to send error message:', sendError);
        }
      });
    });

    // 하트비트 간격 설정
    this.initializeHeartbeat();
  }

  handleMessage(clientId, message) {
    console.log(`📩 Message from ${clientId}:`, message);

    const client = this.clients.get(clientId);
    if (!client) return;

    // 타입에 따른 메시지 라우팅
    switch (message.type) {
      case MESSAGE_TYPE.PING:
        client.ws.send(
          JSON.stringify({
            type: MESSAGE_TYPE.PONG,
            timestamp: new Date().toISOString(),
          })
        );
        break;

      case MESSAGE_TYPE.BROADCAST:
        this.broadcast(message.data, clientId);
        break;

      case MESSAGE_TYPE.PRIVATE:
        this.sendPrivateMessage(message.targetId, message.data);
        break;

      case MESSAGE_TYPE.JOIN_ROOM:
        this.joinRoom(clientId, message.roomId);
        break;

      case MESSAGE_TYPE.LEAVE_ROOM:
        this.leaveRoom(clientId, message.roomId);
        break;

      case MESSAGE_TYPE.ROOM_MESSAGE:
        this.sendToRoom(message.roomId, message.data, clientId);
        break;

      case MESSAGE_TYPE.CHAT:
        // AI 챗 메시지 처리
        this.handleAIChat(clientId, message);
        break;

      case MESSAGE_TYPE.JOIN:
        // AI 대화 세션 참여
        this.joinAIConversation(clientId, message.conversationId);
        break;

      default:
        // 현재는 발신자에게 메시지 에코 백
        client.ws.send(
          JSON.stringify({
            type: MESSAGE_TYPE.ECHO,
            data: message,
            timestamp: new Date().toISOString(),
          })
        );
    }
  }

  broadcast(data, excludeClientId = null) {
    const message = JSON.stringify({
      type: MESSAGE_TYPE.BROADCAST,
      data,
      timestamp: new Date().toISOString(),
    });

    this.clients.forEach((client, clientId) => {
      if (
        clientId !== excludeClientId &&
        client.ws.readyState === WS_READY_STATE.OPEN
      ) {
        client.ws.send(message);
      }
    });
  }

  sendPrivateMessage(clientId, data) {
    const client = this.clients.get(clientId);
    if (client && client.ws.readyState === 1) {
      // WebSocket.OPEN = 1
      client.ws.send(
        JSON.stringify({
          type: MESSAGE_TYPE.PRIVATE,
          data,
          timestamp: new Date().toISOString(),
        })
      );
      return true;
    }
    return false;
  }

  broadcastToAll(data) {
    const message = JSON.stringify({
      type: MESSAGE_TYPE.SERVER,
      data,
      timestamp: new Date().toISOString(),
    });

    this.clients.forEach((client) => {
      if (client.ws.readyState === 1) {
        // WebSocket.OPEN = 1
        client.ws.send(message);
      }
    });
  }

  initializeHeartbeat() {
    const interval = setInterval(() => {
      this.clients.forEach((client, clientId) => {
        if (client.isAlive === false) {
          console.log(`💔 Terminating inactive client: ${clientId}`);
          client.ws.terminate();
          this.clients.delete(clientId);
          return;
        }

        client.isAlive = false;
        client.ws.ping();
      });
    }, CONFIG.HEARTBEAT_INTERVAL);

    this.wss.on('close', () => {
      clearInterval(interval);
    });
  }

  generateClientId() {
    return `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  getAllClientIds() {
    return Array.from(this.clients.keys());
  }

  getClientCount() {
    return this.clients.size;
  }

  // 룸 참여 처리
  joinRoom(clientId, roomId) {
    const client = this.clients.get(clientId);
    if (!client) return false;

    // 방이 존재하지 않으면 생성
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new Set());
    }

    // 클라이언트를 방에 추가
    this.rooms.get(roomId).add(clientId);

    // 클라이언트 데이터에 방 정보 저장
    if (!client.rooms) {
      client.rooms = new Set();
    }
    client.rooms.add(roomId);

    // 클라이언트에게 성공적인 참여 알림
    client.ws.send(
      JSON.stringify({
        type: MESSAGE_TYPE.ROOM_JOINED,
        roomId,
        timestamp: new Date().toISOString(),
      })
    );

    // 다른 방 멤버에게 알림
    this.sendToRoom(
      roomId,
      {
        type: MESSAGE_TYPE.USER_JOINED_ROOM,
        clientId,
        roomId,
      },
      clientId
    );

    console.log(`🚪 Client ${clientId} joined room ${roomId}`);
    return true;
  }

  leaveRoom(clientId, roomId) {
    const client = this.clients.get(clientId);
    if (!client) return false;

    const room = this.rooms.get(roomId);
    if (!room) return false;

    // 방에서 클라이언트 제거
    room.delete(clientId);

    // 클라이언트의 방 목록에서 방 제거
    if (client.rooms) {
      client.rooms.delete(roomId);
    }

    // 방이 비어있으면 삭제
    if (room.size === 0) {
      this.rooms.delete(roomId);
    }

    // 클라이언트에게 알림
    client.ws.send(
      JSON.stringify({
        type: MESSAGE_TYPE.ROOM_LEFT,
        roomId,
        timestamp: new Date().toISOString(),
      })
    );

    // 다른 방 멤버에게 알림
    this.sendToRoom(roomId, {
      type: MESSAGE_TYPE.USER_LEFT_ROOM,
      clientId,
      roomId,
    });

    console.log(`🚪 Client ${clientId} left room ${roomId}`);
    return true;
  }

  sendToRoom(roomId, data, excludeClientId = null) {
    const room = this.rooms.get(roomId);
    if (!room) return 0;

    const message = JSON.stringify({
      type: MESSAGE_TYPE.ROOM_MESSAGE,
      roomId,
      data,
      timestamp: new Date().toISOString(),
    });

    let sentCount = 0;
    room.forEach((clientId) => {
      if (clientId !== excludeClientId) {
        const client = this.clients.get(clientId);
        if (client && client.ws.readyState === 1) {
          // WebSocket.OPEN = 1
          client.ws.send(message);
          sentCount++;
        }
      }
    });

    return sentCount;
  }

  getRoomMemberIds(roomId) {
    const room = this.rooms.get(roomId);
    return room ? Array.from(room) : [];
  }

  getClientRooms(clientId) {
    const client = this.clients.get(clientId);
    return client && client.rooms ? Array.from(client.rooms) : [];
  }

  getRoomCount() {
    return this.rooms.size;
  }

  // 클라이언트 퇴장 시 모든 룸에서 제거
  removeFromAllRooms(clientId) {
    const client = this.clients.get(clientId);
    if (client && client.rooms) {
      client.rooms.forEach((roomId) => {
        this.leaveRoom(clientId, roomId);
      });
    }
  }

  // AI 챗 메시지 처리
  async handleAIChat(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client) return;

    console.log(`💬 Chat message from ${clientId}:`, {
      conversationId: message.conversationId,
      messageLength: message.message?.length,
      toolsCount: message.tools?.length || 0,
      settings: message.settings,
    });

    try {
      client.ws.send(
        JSON.stringify({
          type: MESSAGE_TYPE.CHAT_RECEIVED,
          conversationId: message.conversationId,
          timestamp: new Date().toISOString(),
          status: 'processing',
        })
      );

      await this.persistUserMessage(message);
      await this.processAIResponse(message, clientId);
    } catch (error) {
      console.error('Chat message processing error:', error);

      client.ws.send(
        JSON.stringify({
          type: MESSAGE_TYPE.CHAT_ERROR,
          conversationId: message.conversationId,
          error: error.message,
          timestamp: new Date().toISOString(),
        })
      );
    }
  }

  // 사용자 메시지 저장
  async persistUserMessage(message) {
    const { default: mongoose } = await import('mongoose');
    const Conversation = mongoose.model('Conversation');

    const conversation = await Conversation.findById(message.conversationId);
    if (!conversation) {
      throw new Error('대화를 찾을 수 없습니다.');
    }

    // 사용자 메시지 추가
    const userMessage = {
      role: 'user',
      type: 'text',
      parts: [{ text: message.message }],
      metadata: {
        tools: message.tools || [],
        settings: message.settings || {},
      },
      createdAt: new Date(),
    };

    conversation.messages.push(userMessage);

    // 메타데이터 업데이트
    conversation.metadata.messageCount = conversation.messages.length;
    conversation.metadata.lastMessage = {
      role: userMessage.role,
      content: message.message,
      timestamp: new Date(),
    };
    conversation.metadata.lastActivity = new Date();

    await conversation.save();

    return userMessage;
  }

  async saveAndSendResponse({ conversation, message, client }) {
    conversation.messages.push(message);
    conversation.metadata.messageCount = conversation.messages.length;
    conversation.metadata.lastMessage = {
      role: message.role,
      content: message.parts,
      timestamp: new Date(),
    };
    conversation.metadata.lastActivity = new Date();

    await conversation.save();

    // 클라이언트에게 응답 전송
    client.ws.send(
      JSON.stringify({
        type: MESSAGE_TYPE.AI_RESPONSE,
        conversationId: conversation._id,
        message: {
          role: message.role,
          parts: message.parts,
          createdAt: message.createdAt,
        },
        timestamp: new Date().toISOString(),
      })
    );
  }

  // AI 응답 생성 처리
  async processAIResponse(message, clientId) {
    const client = this.clients.get(clientId);
    if (!client) return;

    const { default: mongoose } = await import('mongoose');
    const Conversation = mongoose.model('Conversation');
    const conversation = await Conversation.findById(message.conversationId);
    if (!conversation) return;

    const agentService = new LlmService();

    const summaryCount = conversation.summary.length;
    agentService.summarySetting({
      aiSummary: conversation.summary.join('\n'),
      lastMessages: conversation.messages.slice(
        summaryCount * process.env.CHAT_SUMMARY_COUNT
      ),
    });

    const conversationHistory = conversation.messages
      .slice(-3)
      .map(({ role, parts }) => ({ role, parts }));

    let isCompleted = false;
    while (!isCompleted) {
      const aiResponse = await agentService.answer(conversationHistory);
      const hasFunctionCall = aiResponse.parts.find(
        (part) => part.functionCall
      );

      conversationHistory.push(aiResponse);
      isCompleted = !hasFunctionCall;

      await this.saveAndSendResponse({
        conversation,
        client,
        message: {
          role: 'model',
          type: hasFunctionCall ? 'tool_call' : 'text',
          parts: aiResponse.parts,
          metadata: {
            model: message.settings?.model || 'gemini-2.0-flash',
            tokens: {
              prompt: 0, // TODO: 실제 토큰 계산
              completion: 0,
              total: 0,
            },
            responseTime: 1000, // TODO: 실제 응답 시간
            finishReason: 'stop',
          },
          createdAt: new Date(),
        },
      });

      if (!hasFunctionCall) return;

      const toolName = hasFunctionCall.functionCall.name;
      const tool = await toolService.searchToolsByName(toolName);

      try {
        const result = await toolService.executeTool(
          tool._id,
          hasFunctionCall.functionCall.args
        );

        const toolResponse = {
          role: 'user',
          type: 'tool_result',
          parts: [
            {
              functionResponse: {
                name: toolName,
                response: result.data,
              },
            },
          ],
        };

        conversationHistory.push(toolResponse);

        await this.saveAndSendResponse({
          conversation,
          client,
          message: {
            ...toolResponse,
            createdAt: new Date(),
          },
        });
      } catch (error) {
        await this.saveAndSendResponse({
          conversation,
          client,
          message: {
            role: 'model',
            type: 'tool_result',
            parts: [
              { text: `TOOL 호출 에러{${toolName}}  - ${error.message}` },
            ],
            metadata: {
              model: message.settings?.model || 'gemini-2.0-flash',
              tokens: {
                prompt: 0, // TODO: 실제 토큰 계산
                completion: 0,
                total: 0,
              },
              responseTime: 1000, // TODO: 실제 응답 시간
              finishReason: 'stop',
            },
            createdAt: new Date(),
          },
        });

        isCompleted = true;
      }
    }
  }

  // AI 대화 세션 참여
  joinAIConversation(clientId, conversationId) {
    const client = this.clients.get(clientId);
    if (!client) return false;

    // 대화방 참여 로직
    if (!client.conversations) {
      client.conversations = new Set();
    }
    client.conversations.add(conversationId);

    // 참여 확인 전송
    client.ws.send(
      JSON.stringify({
        type: MESSAGE_TYPE.CONVERSATION_JOINED,
        conversationId,
        timestamp: new Date().toISOString(),
      })
    );

    console.log(`💬 Client ${clientId} joined conversation ${conversationId}`);
    return true;
  }
}

export default new WebSocketServer();
