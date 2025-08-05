import express from 'express';
import { body, validationResult } from 'express-validator';
import mongoose from 'mongoose';

const router = express.Router();

// 런타임에 모델 가져오기
const getConversation = () => mongoose.model('Conversation');

const validateConversation = [
  body('title').optional().trim().isLength({ max: 200 }),
  body('systemPrompt').optional().trim().isLength({ max: 2000 }),
  body('aiSettings').optional().isObject(),
];

// 오류 처리
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// GET /api/conversations - 사용자의 대화 목록 조회
router.get('/', async (req, res) => {
  try {
    const userId = req.userId || '507f1f77bcf86cd799439011'; // TODO: 실제 인증된 사용자 ID
    const {
      page = 1,
      limit = 20,
      status = 'active',
      sortBy = 'lastMessage',
    } = req.query;

    const Conversation = getConversation();
    const skip = (page - 1) * limit;

    const conversations = await Conversation.findUserConversations(userId, {
      limit: parseInt(limit),
      skip,
      status,
      sortBy,
    });

    res.json({
      conversations,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: await Conversation.countDocuments({ userId, status }),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/conversations - 새 대화 시작
router.post(
  '/',
  validateConversation,
  handleValidationErrors,
  async (req, res) => {
    try {
      const userId = req.userId || '507f1f77bcf86cd799439011'; // TODO: 실제 인증된 사용자 ID
      const { title, systemPrompt, aiSettings } = req.body;

      const Conversation = getConversation();

      // 새 대화 생성
      const conversation = new Conversation({
        userId,
        title: title || 'New Conversation',
        systemPrompt: systemPrompt || 'You are a helpful AI assistant.',
        aiSettings: aiSettings || {},
        messages: [],
        metadata: {},
      });

      await conversation.save();

      res.status(201).json({
        message: '새 대화가 생성되었습니다.',
        conversation,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// GET /api/conversations/:id - 특정 대화 조회
router.get('/:id', async (req, res) => {
  try {
    const userId = req.userId || '507f1f77bcf86cd799439011'; // TODO: 실제 인증된 사용자 ID
    const { id } = req.params;
    const { limit = 50, before = null } = req.query;

    const Conversation = getConversation();
    const conversation = await Conversation.findById(id);

    if (!conversation) {
      return res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    }

    // 소유자 확인
    if (conversation.userId.toString() !== userId) {
      // 공유된 대화인지 확인
      if (!conversation.sharing.isPublic) {
        return res
          .status(403)
          .json({ error: '이 대화에 접근할 권한이 없습니다.' });
      }
    }

    // 최근 메시지 조회
    const messages = conversation.getRecentMessages(parseInt(limit), before);

    res.json({
      conversation: {
        ...conversation.toObject(),
        messages,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/conversations/:id - 대화 설정 업데이트
router.put('/:id', async (req, res) => {
  try {
    const userId = req.userId || '507f1f77bcf86cd799439011'; // TODO: 실제 인증된 사용자 ID
    const { id } = req.params;

    const { title, systemPrompt, aiSettings, tags, isFavorite } = req.body;

    const Conversation = getConversation();
    const conversation = await Conversation.findById(id);

    if (!conversation) {
      return res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    }

    // 소유자 확인
    if (conversation.userId.toString() !== userId) {
      return res
        .status(403)
        .json({ error: '이 대화를 수정할 권한이 없습니다.' });
    }

    // 업데이트 필드
    if (title !== undefined) conversation.title = title;
    if (systemPrompt !== undefined) conversation.systemPrompt = systemPrompt;
    if (aiSettings !== undefined)
      conversation.aiSettings = { ...conversation.aiSettings, ...aiSettings };
    if (tags !== undefined) conversation.tags = tags;
    if (isFavorite !== undefined) conversation.isFavorite = isFavorite;

    await conversation.save();

    res.json({
      message: '대화 설정이 업데이트되었습니다.',
      conversation,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/conversations/:id - 대화 삭제
router.delete('/:id', async (req, res) => {
  try {
    const userId = req.userId || '507f1f77bcf86cd799439011'; // TODO: 실제 인증된 사용자 ID
    const { id } = req.params;

    const Conversation = getConversation();
    const conversation = await Conversation.findById(id);

    if (!conversation) {
      return res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    }

    // 소유자 확인
    if (conversation.userId.toString() !== userId) {
      return res
        .status(403)
        .json({ error: '이 대화를 삭제할 권한이 없습니다.' });
    }

    // Soft delete
    conversation.status = 'deleted';
    await conversation.save();

    res.json({
      message: '대화가 삭제되었습니다.',
      conversationId: id,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
