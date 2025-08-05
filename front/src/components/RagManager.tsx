import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Edit2,
  Trash2,
  Save,
  AlertCircle,
  Loader,
  FileText,
} from 'lucide-react';
import type { Rag } from '../types/rag';
import { ragAPI } from '../services/ragApi';

interface RagManagerProps {
  isOpen: boolean;
  onClose: () => void;
  rags: Rag[];
  onUpdateRags: (rags: Rag[]) => void;
}

const RagManager: React.FC<RagManagerProps> = ({
  isOpen,
  onClose,
  rags,
  onUpdateRags,
}) => {
  const [editingRag, setEditingRag] = useState<Rag | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState<{
    title: string;
    category: string;
    content: string;
  }>({
    title: '',
    category: '',
    content: '',
  });
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});

  const categories = [
    { value: 'general', label: '일반' },
    { value: 'technical', label: '기술' },
    { value: 'business', label: '비즈니스' },
    { value: 'education', label: '교육' },
    { value: 'medical', label: '의료' },
    { value: 'legal', label: '법률' },
    { value: 'custom', label: '사용자 정의' },
  ];

  // RAG 목록 로드
  useEffect(() => {
    if (isOpen) {
      loadRags();
    }
  }, [isOpen]);

  const loadRags = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const loadedRags = await ragAPI.getRags();
      onUpdateRags(loadedRags);
    } catch (error) {
      console.error('Failed to load rags:', error);
      setError('RAG 목록을 불러오는데 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.title.trim()) {
      errors.title = 'RAG 제목은 필수입니다.';
    }

    if (!formData.category.trim()) {
      errors.category = '카테고리는 필수입니다.';
    }

    if (!formData.content.trim()) {
      errors.content = '내용은 필수입니다.';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreate = () => {
    setIsCreating(true);
    setEditingRag(null);
    setFormData({
      title: '',
      category: 'general',
      content: '',
    });
    setValidationErrors({});
  };

  const handleEdit = (rag: Rag) => {
    setEditingRag(rag);
    setIsCreating(false);
    setFormData({
      title: rag.title,
      category: rag.category,
      content: rag.content,
    });
    setValidationErrors({});
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setIsSaving(true);
    setError(null);

    try {
      if (isCreating) {
        // 새 RAG 생성
        await ragAPI.createRag({
          title: formData.title,
          category: formData.category,
          content: formData.content,
        });
        // 생성 후 전체 목록 다시 불러오기
        await loadRags();
      } else if (editingRag) {
        // RAG 수정
        await ragAPI.updateRag(editingRag._id || '', {
          title: formData.title,
          category: formData.category,
          content: formData.content,
        });
        // 수정 후 전체 목록 다시 불러오기
        await loadRags();
      }

      // 폼 초기화
      setIsCreating(false);
      setEditingRag(null);
      setFormData({
        title: '',
        category: 'general',
        content: '',
      });
      setValidationErrors({});
    } catch (error) {
      console.error('Failed to save rag:', error);
      setError('RAG 저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (ragId: string) => {
    if (window.confirm('정말로 이 RAG를 삭제하시겠습니까?')) {
      try {
        await ragAPI.deleteRag(ragId);
        // 삭제 후 전체 목록 다시 불러오기
        await loadRags();
      } catch (error) {
        console.error('Failed to delete rag:', error);
        setError('RAG 삭제에 실패했습니다.');
      }
    }
  };

  const handleToggleEnabled = async (ragId: string) => {
    const rag = rags.find(r => r._id === ragId);
    if (!rag) return;

    try {
      await ragAPI.updateRag(ragId, { enabled: !rag.enabled });
      // 상태 변경 후 전체 목록 다시 불러오기
      await loadRags();
    } catch (error) {
      console.error('Failed to toggle rag:', error);
      setError('RAG 상태 변경에 실패했습니다.');
    }
  };

  const handleCancel = () => {
    setIsCreating(false);
    setEditingRag(null);
    setFormData({
      title: '',
      category: 'general',
      content: '',
    });
    setValidationErrors({});
  };

  if (!isOpen) return null;

  return (
    <div className="tools-manager-overlay">
      <div className="tools-manager-panel">
        <div className="tools-manager-header">
          <h2>
            <FileText size={24} />
            RAG 관리
          </h2>
          <button onClick={onClose} className="close-button">
            <X size={24} />
          </button>
        </div>

        <div className="tools-manager-content">
          {/* 에러 메시지 */}
          {error && (
            <div className="error-banner">
              <AlertCircle size={20} />
              <span>{error}</span>
              <button onClick={() => setError(null)} className="close-error">
                <X size={16} />
              </button>
            </div>
          )}

          {/* RAG 목록 */}
          {!isCreating && !editingRag && (
            <>
              <div className="tools-list-header">
                <h3>RAG 목록</h3>
                <button onClick={handleCreate} className="add-tool-btn">
                  <Plus size={20} />
                  새 RAG 추가
                </button>
              </div>

              <div className="tools-list">
                {isLoading ? (
                  <div className="loading-state">
                    <Loader className="spinner" size={32} />
                    <p>RAG 목록을 불러오는 중...</p>
                  </div>
                ) : rags.length === 0 ? (
                  <div className="empty-tools">
                    <p>등록된 RAG가 없습니다.</p>
                    <p>새 RAG를 추가해보세요!</p>
                  </div>
                ) : (
                  rags.map((rag) => (
                    <div
                      key={rag._id}
                      className={`tool-item ${
                        rag.enabled === false ? 'disabled' : ''
                      }`}
                    >
                      <div className="tool-info">
                        <h4>{rag.title}</h4>
                        <div className="tool-meta">
                          <span className="tool-category">
                            {categories.find((c) => c.value === rag.category)
                              ?.label || rag.category}
                          </span>
                        </div>
                        <p className="rag-content-preview">
                          {rag.content.substring(0, 150)}...
                        </p>
                      </div>
                      <div className="tool-actions">
                        <label className="toggle-switch">
                          <input
                            type="checkbox"
                            checked={rag.enabled !== false}
                            onChange={() => handleToggleEnabled(rag._id || '')}
                          />
                          <span className="toggle-slider"></span>
                        </label>
                        <button
                          className="tool-action-btn"
                          onClick={() => handleEdit(rag)}
                          title="편집"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          className="tool-action-btn delete"
                          onClick={() => handleDelete(rag._id || '')}
                          title="삭제"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* RAG 생성/편집 폼 */}
          {(isCreating || editingRag) && (
            <div className="tool-form">
              <h3>{isCreating ? '새 RAG 추가' : 'RAG 편집'}</h3>

              <div className="form-group">
                <label>
                  RAG 제목 <span className="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  placeholder="RAG 제목을 입력하세요"
                  className={validationErrors.title ? 'error' : ''}
                  autoFocus
                />
                {validationErrors.title && (
                  <span className="error-message">
                    <AlertCircle size={14} /> {validationErrors.title}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label>
                  카테고리 <span className="required">*</span>
                </label>
                <select
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({ ...formData, category: e.target.value })
                  }
                  className={validationErrors.category ? 'error' : ''}
                >
                  <option value="">카테고리를 선택하세요</option>
                  {categories.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                {validationErrors.category && (
                  <span className="error-message">
                    <AlertCircle size={14} /> {validationErrors.category}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label>
                  내용 <span className="required">*</span>
                </label>
                <textarea
                  value={formData.content}
                  onChange={(e) =>
                    setFormData({ ...formData, content: e.target.value })
                  }
                  placeholder="RAG 내용을 입력하세요"
                  rows={10}
                  className={validationErrors.content ? 'error' : ''}
                />
                {validationErrors.content && (
                  <span className="error-message">
                    <AlertCircle size={14} /> {validationErrors.content}
                  </span>
                )}
              </div>

              <div className="form-actions">
                <button onClick={handleCancel} className="cancel-btn">
                  취소
                </button>
                <button
                  onClick={handleSave}
                  className="save-btn"
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader className="spinner" size={16} />
                      저장 중...
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      저장
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RagManager;
