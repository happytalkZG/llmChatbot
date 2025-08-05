import React, { useState, useRef, useEffect, useCallback, memo } from 'react';
import {
  Send,
  Bot,
  User,
  AlertCircle,
  Code,
  Image,
  Wrench,
  CheckCircle,
} from 'lucide-react';
import type { Message } from '../types/chat';

interface ChatInterfaceProps {
  messages: Message[];
  onSendMessage: (content: string) => void;
  isLoading?: boolean;
}

// 메시지 컴포넌트를 별도로 분리하여 메모이제이션
const MessageComponent = memo(({ message }: { message: Message }) => {
  const renderMessageContent = () => {
    const messageType = message.type || 'text';

    switch (messageType) {
      case 'text':
        return <p>{message.content}</p>;

      case 'code':
        return (
          <div className="code-block">
            <div className="code-header">
              <Code size={16} />
              <span>{message.metadata?.language || 'code'}</span>
            </div>
            <pre>
              <code>{message.content}</code>
            </pre>
          </div>
        );

      case 'image':
        return (
          <div className="image-block">
            {message.metadata?.imageUrl ? (
              <img src={message.metadata.imageUrl} alt="Image" />
            ) : (
              <div className="image-placeholder">
                <Image size={40} />
                <p>이미지를 불러올 수 없습니다</p>
              </div>
            )}
            {message.content && (
              <p className="image-caption">{message.content}</p>
            )}
          </div>
        );

      case 'error':
        return (
          <div className="error-block">
            <AlertCircle size={16} />
            <p>{message.content}</p>
            {message.metadata?.error && (
              <details className="error-details">
                <summary>상세 정보</summary>
                <pre>{message.metadata.error}</pre>
              </details>
            )}
          </div>
        );

      case 'tool_call':
        return (
          <div className="tool-call-block">
            <div className="tool-header">
              <Wrench size={16} />
              <span>
                도구 실행: {message.metadata?.toolName || '알 수 없는 도구'}
              </span>
            </div>
            <p>{message.content}</p>
            {message.metadata?.toolParams && (
              <details className="tool-params">
                <summary>파라미터</summary>
                <pre>
                  {JSON.stringify(message.metadata.toolParams, null, 2)}
                </pre>
              </details>
            )}
          </div>
        );

      case 'tool_result':
        return (
          <div className="tool-result-block">
            <div className="tool-header">
              <CheckCircle size={16} />
              <span>
                도구 결과: {message.metadata?.toolName || '알 수 없는 도구'}
              </span>
            </div>
            <p>{message.content}</p>
          </div>
        );

      case 'loading':
        return (
          <div className="typing-indicator">
            <span></span>
            <span></span>
            <span></span>
          </div>
        );

      default:
        return <p>{message.content}</p>;
    }
  };

  return (
    <div
      className={`message ${message.role} ${message.type || 'text'}`}
    >
      <div className="message-avatar">
        {message.role === 'user' ? <User size={20} /> : <Bot size={20} />}
      </div>
      <div className="message-content">
        {renderMessageContent()}
        <span className="message-time">
          {new Date(message.timestamp).toLocaleTimeString('ko-KR')}
        </span>
      </div>
    </div>
  );
});

MessageComponent.displayName = 'MessageComponent';

const ChatInterface: React.FC<ChatInterfaceProps> = ({
  messages,
  onSendMessage,
  isLoading = false,
}) => {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevMessageLengthRef = useRef(messages.length);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  // 메시지가 추가될 때만 스크롤
  useEffect(() => {
    if (messages.length > prevMessageLengthRef.current) {
      scrollToBottom();
    }
    prevMessageLengthRef.current = messages.length;
  }, [messages.length, scrollToBottom]);

  // isLoading 상태가 true에서 false로 변경될 때만 포커스 (봇 응답 완료 시)
  useEffect(() => {
    if (!isLoading) {
      inputRef.current?.focus();
    }
  }, [isLoading]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input);
      setInput('');
    }
  }, [input, isLoading, onSendMessage]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
  }, []);

  return (
    <div className="chat-interface">
      <div className="messages-container">
        {messages.map((message) => (
          <MessageComponent key={message.id} message={message} />
        ))}
        {isLoading && (
          <div className="message model loading no-animation">
            <div className="message-avatar">
              <Bot size={20} />
            </div>
            <div className="message-content">
              <div className="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      <form onSubmit={handleSubmit} className="input-form">
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={handleInputChange}
          placeholder="메시지를 입력하세요..."
          disabled={isLoading}
          className="message-input"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="send-button"
        >
          <Send size={20} />
        </button>
      </form>
    </div>
  );
};

export default ChatInterface;