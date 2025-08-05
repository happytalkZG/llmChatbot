import React from 'react';
import { MessageSquare, Plus, Trash2 } from 'lucide-react';
import type { Chat } from '../types/chat';

interface ChatListProps {
  chats: Chat[];
  activeChat: string | null;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat: (chatId: string) => void;
}

const ChatList: React.FC<ChatListProps> = ({
  chats,
  activeChat,
  onSelectChat,
  onNewChat,
  onDeleteChat,
}) => {
  return (
    <div className="chat-list">
      <div className="chat-list-header">
        <h2>채팅 목록</h2>
        <button onClick={onNewChat} className="new-chat-btn">
          <Plus size={20} />새 채팅
        </button>
      </div>
      <div className="chat-list-items">
        {chats.map((chat) => (
          <div
            key={chat.id}
            className={`chat-item ${activeChat === chat.id ? 'active' : ''}`}
            onClick={() => onSelectChat(chat.id)}
          >
            <MessageSquare size={18} />
            <div className="chat-item-content">
              <h3>{chat.title}</h3>
              {chat.description && (
                <p className="chat-description">{chat.description}</p>
              )}
              <p className="chat-date">
                {new Date(chat.updatedAt).toLocaleDateString('ko-KR')} {new Date(chat.updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            <button
              className="delete-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteChat(chat.id);
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {chats.length === 0 && (
          <div className="empty-state">
            <p>채팅이 없습니다</p>
            <p>새 채팅을 시작해보세요!</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatList;
