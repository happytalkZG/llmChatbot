import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Settings as SettingsIcon, Wrench, FileText } from 'lucide-react';
import ChatList from './components/ChatList';
import ChatInterface from './components/ChatInterface';
import Settings from './components/Settings';
import ToolsManager from './components/ToolsManager';
import RagManager from './components/RagManager';
import type { Chat, Message, LLMSettings } from './types/chat';
import type { Tool } from './types/tool';
import type { Rag } from './types/rag';
import { conversationAPI } from './services/conversationApi';
import { config } from './config/env';
import './App.css';
import './components/ToolsManager.css';
import './components/RagManager.css';

function App() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [isRagOpen, setIsRagOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const chatsRef = useRef<Chat[]>([]);

  // Store messages separately by conversationId
  const [messagesByConversation, setMessagesByConversation] = useState<
    Record<string, Message[]>
  >({});

  const [settings, setSettings] = useState<LLMSettings>({
    model: 'gpt-4',
    temperature: 0.7,
    maxTokens: 2000,
    topP: 0.9,
  });

  // 도구 상태 관리
  const [tools, setTools] = useState<Tool[]>([]);

  // RAG 상태 관리
  const [rags, setRags] = useState<Rag[]>([]);

  // Load conversations from API
  useEffect(() => {
    const loadConversations = async () => {
      try {
        console.log('Loading conversations from API...');
        const conversations = await conversationAPI.getConversations();
        console.log('Loaded conversations:', conversations);
        console.log(
          'Conversation structure:',
          conversations.length > 0 ? conversations[0] : 'No conversations'
        );

        // 빈 배열이거나 데이터가 없는 경우 처리
        if (!conversations || conversations.length === 0) {
          console.log('No conversations found from API');
          setChats([]);
          return;
        }

        const loadedChats: Chat[] = conversations.map((conv) => {
          console.log('Processing conversation:', conv);
          return {
            id: conv.id || conv._id || Date.now().toString(),
            conversationId: conv.id || conv._id || Date.now().toString(),
            title: conv.name || conv.title || '제목 없음',
            description: conv.description,
            messages: messagesByConversation[conv.id] || [],
            isPublic: conv.isPublic !== undefined ? conv.isPublic : true,
            createdAt: new Date(conv.createdAt || Date.now()),
            updatedAt: conv.updatedAt
              ? new Date(conv.updatedAt)
              : new Date(conv.createdAt || Date.now()),
          };
        });

        console.log('Mapped chats:', loadedChats);
        setChats(loadedChats);

        // Load messages from conversations data
        conversations.forEach((conv: any) => {
          if (conv.messages && Array.isArray(conv.messages)) {
            const conversationId = conv.id || conv._id;
            const messages: Message[] = conv.messages.map((msg: any) => ({
              id: msg._id || msg.id || Date.now().toString(),
              role: msg.role as 'user' | 'system' | 'model',
              content: msg.parts?.[0]?.text || msg.content || '',
              timestamp: new Date(msg.createdAt || msg.updatedAt || Date.now()),
              type: msg.type || 'text',
              metadata: msg.metadata || undefined,
            }));

            setMessagesByConversation((prev) => ({
              ...prev,
              [conversationId]: messages,
            }));
          }
        });

        if (loadedChats.length > 0 && !activeChat) {
          setActiveChat(loadedChats[0].id);
        }
      } catch (error) {
        console.error('Failed to load conversations:', error);
        // Fallback to localStorage if API fails
        const savedChats = localStorage.getItem('llm-chats');
        const savedMessages = localStorage.getItem('llm-messages');

        if (savedChats) {
          const parsedChats = JSON.parse(savedChats);
          console.log('Loaded from localStorage:', parsedChats);
          setChats(parsedChats);
          if (parsedChats.length > 0 && !activeChat) {
            setActiveChat(parsedChats[0].id);
          }
        }

        if (savedMessages) {
          const parsedMessages = JSON.parse(savedMessages);
          setMessagesByConversation(parsedMessages);
        }
      }
    };

    loadConversations();
  }, []);

  // Save chats and messages to localStorage as backup
  useEffect(() => {
    chatsRef.current = chats; // Update ref whenever chats change
    localStorage.setItem('llm-chats', JSON.stringify(chats));
    localStorage.setItem(
      'llm-messages',
      JSON.stringify(messagesByConversation)
    );
  }, [chats, messagesByConversation]);

  // Load tools from API (도구는 이제 ToolsManager에서 직접 API로 관리)
  // localStorage는 백업용으로만 사용
  useEffect(() => {
    const savedTools = localStorage.getItem('llm-tools');
    if (savedTools) {
      try {
        const parsedTools = JSON.parse(savedTools);
        setTools(parsedTools);
      } catch (error) {
        console.error('Failed to parse saved tools:', error);
      }
    }
  }, []);

  useEffect(() => {
    // 백업용으로 localStorage에 저장
    localStorage.setItem('llm-tools', JSON.stringify(tools));
  }, [tools]);

  // Load RAGs from localStorage (백업용)
  useEffect(() => {
    const savedRags = localStorage.getItem('llm-rags');
    if (savedRags) {
      try {
        const parsedRags = JSON.parse(savedRags);
        setRags(parsedRags);
      } catch (error) {
        console.error('Failed to parse saved rags:', error);
      }
    }
  }, []);

  useEffect(() => {
    // 백업용으로 localStorage에 저장
    localStorage.setItem('llm-rags', JSON.stringify(rags));
  }, [rags]);

  // WebSocket connection
  useEffect(() => {
    const connectWebSocket = () => {
      try {
        const ws = new WebSocket(config.WS_URL);

        ws.onopen = () => {
          console.log('WebSocket connected');
          setWsConnected(true);

          // Join the active conversation if one is selected
          if (activeChat) {
            const currentChat = chats.find((chat) => chat.id === activeChat);
            if (currentChat?.conversationId) {
              const joinMessage = {
                type: 'join',
                conversationId: currentChat.conversationId,
              };
              ws.send(JSON.stringify(joinMessage));

              // Request messages for this conversation
              const getMessagesRequest = {
                type: 'get_messages',
                conversationId: currentChat.conversationId,
              };
              ws.send(JSON.stringify(getMessagesRequest));
            }
          }
        };
        //서버응답
        ws.onmessage = (event) => {
          console.log('WebSocket message received:', event.data);

          try {
            const response = JSON.parse(event.data);

            // Handle conversation data with messages
            if (
              response.conversations &&
              Array.isArray(response.conversations)
            ) {
              console.log(
                'Received conversations with messages:',
                response.conversations
              );

              // Update messages for each conversation
              response.conversations.forEach((conv: any) => {
                if (conv._id && conv.messages && Array.isArray(conv.messages)) {
                  const conversationId = conv._id;

                  // Convert server messages to our Message type
                  const messages: Message[] = conv.messages.map((msg: any) => ({
                    id: msg._id || msg.id || Date.now().toString(),
                    role: (msg.role === 'assistant' ? 'model' : msg.role) as
                      | 'user'
                      | 'system'
                      | 'model',
                    content:
                      msg.parts?.[0]?.text ||
                      msg.content ||
                      `TOOL 호출중.  - ${msg.parts?.[0]?.functionCall.name} }` ||
                      '',
                    timestamp: new Date(
                      msg.createdAt || msg.updatedAt || Date.now()
                    ),
                    type: msg.role || 'text',
                    metadata: msg.metadata || undefined,
                  }));

                  console.log({ messages });

                  // Update messages for this conversation
                  setMessagesByConversation((prev) => ({
                    ...prev,
                    [conversationId]: messages,
                  }));
                }
              });

              setIsLoading(false);
            }
            // Handle single message response (기존 코드 유지)
            else if (
              response.type === 'ai_response' &&
              response.message &&
              response.conversationId
            ) {
              console.log(
                'Received AI response for conversation:',
                response.conversationId
              );
              console.log('Current chats array:', chats);
              console.log(
                'Looking for conversationId:',
                response.conversationId
              );

              // Find chat by conversationId using ref to get the latest chats
              const targetChat = chatsRef.current.find(
                (chat) => chat.conversationId === response.conversationId
              );
              if (!targetChat) {
                console.warn(
                  'No chat found for conversationId:',
                  response.conversationId,
                  'Available conversationIds:',
                  chatsRef.current.map((c) => c.conversationId)
                );
                return;
              }

              const assistantMessage: Message = {
                id:
                  response.message._id ||
                  response.message.id ||
                  Date.now().toString(),
                role: response.message.role as 'user' | 'system' | 'model',
                content:
                  response.message.parts?.[0]?.text ||
                  response.message.content ||
                  `TOOL 호출중${response.message.parts?.[0]?.functionCall.name}` ||
                  '',
                timestamp: new Date(
                  response.message.createdAt || response.timestamp || Date.now()
                ),
                type: response.message.role || 'text',
                metadata: response.message.metadata,
              };

              console.log('Adding model message:', assistantMessage);

              // Update messages for the specific conversation
              setMessagesByConversation((prev) => {
                const updated = {
                  ...prev,
                  [response.conversationId]: [
                    ...(prev[response.conversationId] || []),
                    assistantMessage,
                  ],
                };
                // console.log(
                //   'Updated messages for conversation:',
                //   response.conversationId,
                //   updated[response.conversationId]
                // );
                return updated;
              });

              // Update chat's updatedAt
              setChats((prevChats) =>
                prevChats.map((chat) =>
                  chat.conversationId === response.conversationId
                    ? {
                        ...chat,
                        updatedAt: new Date(),
                      }
                    : chat
                )
              );
              setIsLoading(false);
            }
          } catch (error) {
            console.error('Error parsing WebSocket message:', error);
          }
        };

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          setWsConnected(false);
        };

        ws.onclose = () => {
          console.log('WebSocket disconnected');
          setWsConnected(false);
          // Attempt to reconnect after 3 seconds
          setTimeout(connectWebSocket, 3000);
        };

        wsRef.current = ws;
      } catch (error) {
        console.error('Failed to connect WebSocket:', error);
        setTimeout(connectWebSocket, 3000);
      }
    };

    connectWebSocket();

    // Cleanup on unmount
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const handleNewChat = async () => {
    try {
      const conversation = await conversationAPI.createConversation({
        name: '새 대화',
        isPublic: true,
      });
      const newChat: Chat = {
        id: conversation.id,
        conversationId: conversation.id,
        title: conversation.name,
        messages: [],
        createdAt: new Date(conversation.createdAt),
        updatedAt: new Date(conversation.createdAt),
        isPublic: true,
      };
      setChats([newChat, ...chats]);
      setActiveChat(newChat.id);

      // Refresh conversation list to ensure consistency
      const updatedConversations = await conversationAPI.getConversations();
      const updatedChats: Chat[] = updatedConversations.map((conv) => ({
        id: conv.id,
        conversationId: conv.id,
        title: conv.name,
        messages: [],
        createdAt: new Date(conv.createdAt),
        updatedAt: conv.updatedAt
          ? new Date(conv.updatedAt)
          : new Date(conv.createdAt),
        isPublic: true,
      }));
      setChats(updatedChats);
      setActiveChat(conversation.id);
    } catch (error) {
      console.error('Failed to create conversation:', error);
      // Fallback to local chat creation
      const newChat: Chat = {
        id: Date.now().toString(),
        conversationId: Date.now().toString(),
        title: '새 대화',
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isPublic: true,
      };
      setChats([newChat, ...chats]);
      setActiveChat(newChat.id);
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    try {
      const chat = chats.find((c) => c.id === chatId);
      if (chat?.conversationId) {
        await conversationAPI.deleteConversation(chat.conversationId);
      }
      setChats(chats.filter((chat) => chat.id !== chatId));
      if (activeChat === chatId) {
        setActiveChat(chats.length > 1 ? chats[0].id : null);
      }
    } catch (error) {
      console.error('Failed to delete conversation:', error);
      // Still remove from local state even if API fails
      setChats(chats.filter((chat) => chat.id !== chatId));
      if (activeChat === chatId) {
        setActiveChat(chats.length > 1 ? chats[0].id : null);
      }
    }
  };

  //전송부
  const handleSendMessage = async (content: string) => {
    if (!activeChat) {
      await handleNewChat();
      return;
    }

    const currentChat = chats.find((chat) => chat.id === activeChat);
    if (!currentChat) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date(),
    };

    // Update messages for the specific conversation
    setMessagesByConversation((prev) => ({
      ...prev,
      [currentChat.conversationId]: [
        ...(prev[currentChat.conversationId] || []),
        userMessage,
      ],
    }));

    // Update chat's updatedAt
    setChats((prevChats) =>
      prevChats.map((chat) =>
        chat.id === activeChat
          ? {
              ...chat,
              updatedAt: new Date(),
            }
          : chat
      )
    );

    // Send message through WebSocket
    setIsLoading(true);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      // Find the current chat to get conversationId
      const currentChat = chats.find((chat) => chat.id === activeChat);
      if (!currentChat?.conversationId) {
        console.error('No conversation ID found for current chat');
        return;
      }

      // Send message with conversationId and settings to WebSocket server
      const messageData = {
        type: 'chat',
        conversationId: currentChat.conversationId,
        chatId: activeChat,
        message: content,
        settings: {
          model: settings.model,
          temperature: settings.temperature,
          maxTokens: settings.maxTokens,
          topP: settings.topP,
        },
        tools: tools.filter((tool) => tool.enabled), // 활성화된 도구만 전송
        rags: rags.filter((rag) => rag.enabled), // 활성화된 RAG만 전송
      };

      wsRef.current.send(JSON.stringify(messageData));
    } else {
      // Fallback if WebSocket is not connected
      console.warn('WebSocket not connected, using fallback');
      setTimeout(() => {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'system',
          content: `WebSocket 연결이 끊어졌습니다. 서버에 연결할 수 없습니다.`,
          timestamp: new Date(),
        };

        // Update messages for the specific conversation
        if (currentChat) {
          setMessagesByConversation((prev) => ({
            ...prev,
            [currentChat.conversationId]: [
              ...(prev[currentChat.conversationId] || []),
              assistantMessage,
            ],
          }));
        }

        setIsLoading(false);
      }, 500);
    }
  };

  const handleSelectChat = async (chatId: string) => {
    const previousChat = chats.find((chat) => chat.id === activeChat);
    const newChat = chats.find((chat) => chat.id === chatId);

    // If WebSocket is connected and we're switching conversations
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      // Leave previous conversation
      if (
        previousChat?.conversationId &&
        previousChat.conversationId !== newChat?.conversationId
      ) {
        const leaveMessage = {
          type: 'leave',
          conversationId: previousChat.conversationId,
        };
        wsRef.current.send(JSON.stringify(leaveMessage));
      }

      // Join new conversation
      if (newChat?.conversationId) {
        const joinMessage = {
          type: 'join',
          conversationId: newChat.conversationId,
        };
        wsRef.current.send(JSON.stringify(joinMessage));

        // Request messages for this conversation
        const getMessagesRequest = {
          type: 'get_messages',
          conversationId: newChat.conversationId,
        };
        wsRef.current.send(JSON.stringify(getMessagesRequest));
      }
    }

    setActiveChat(chatId);
  };

  const currentChat = useMemo(
    () => chats.find((chat) => chat.id === activeChat),
    [chats, activeChat]
  );

  const currentMessages = useMemo(
    () =>
      currentChat
        ? messagesByConversation[currentChat.conversationId] || []
        : [],
    [currentChat, messagesByConversation]
  );

  return (
    <div className="app">
      <div className="sidebar">
        <ChatList
          chats={chats}
          activeChat={activeChat}
          onSelectChat={handleSelectChat}
          onNewChat={handleNewChat}
          onDeleteChat={handleDeleteChat}
        />
      </div>
      <div className="main-content">
        <div className="header">
          <h1>LLM 챗봇</h1>
          <div className="header-actions">
            <div
              className={`connection-status ${
                wsConnected ? 'connected' : 'disconnected'
              }`}
            >
              <span className="status-dot"></span>
              <span>{wsConnected ? '연결됨' : '연결 중...'}</span>
            </div>
            <button
              className="tools-button"
              onClick={() => setIsToolsOpen(true)}
              title="도구 관리"
            >
              <Wrench size={24} />
            </button>
            <button
              className="rag-button"
              onClick={() => setIsRagOpen(true)}
              title="RAG 관리"
            >
              <FileText size={24} />
            </button>
            <button
              className="settings-button"
              onClick={() => setIsSettingsOpen(true)}
              title="설정"
            >
              <SettingsIcon size={24} />
            </button>
          </div>
        </div>
        {currentChat ? (
          <ChatInterface
            messages={currentMessages}
            onSendMessage={handleSendMessage}
            isLoading={isLoading}
          />
        ) : (
          <div className="empty-chat">
            <h2>채팅을 선택하거나 새로 시작하세요</h2>
            <button onClick={handleNewChat} className="start-chat-btn">
              새 채팅 시작하기
            </button>
          </div>
        )}
      </div>
      <Settings
        settings={settings}
        onUpdateSettings={setSettings}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
      <ToolsManager
        isOpen={isToolsOpen}
        onClose={() => setIsToolsOpen(false)}
        tools={tools}
        onUpdateTools={setTools}
      />
      <RagManager
        isOpen={isRagOpen}
        onClose={() => setIsRagOpen(false)}
        rags={rags}
        onUpdateRags={setRags}
      />
    </div>
  );
}

export default App;
