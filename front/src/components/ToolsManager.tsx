import React, { useState, useEffect } from 'react';
import { X, Plus, Edit2, Trash2, Save, AlertCircle, Loader } from 'lucide-react';
import type { Tool, ToolFormData, ToolParameter } from '../types/tool';
import { toolAPI } from '../services/toolApi';
import ParameterEditor from './ParameterEditor';

interface ToolsManagerProps {
  isOpen: boolean;
  onClose: () => void;
  tools: Tool[];
  onUpdateTools: (tools: Tool[]) => void;
}

const ToolsManager: React.FC<ToolsManagerProps> = ({
  isOpen,
  onClose,
  tools,
  onUpdateTools,
}) => {
  const [editingTool, setEditingTool] = useState<Tool | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState<ToolFormData>({
    name: '',
    description: '',
    category: 'custom',
    enabled: true,
    apiUrl: '',
    method: 'GET',
    headers: {},
    parameters: [],
  });
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const categories = [
    { value: 'search', label: '검색' },
    { value: 'code', label: '코드' },
    { value: 'file', label: '파일' },
    { value: 'image', label: '이미지' },
    { value: 'web', label: '웹' },
    { value: 'custom', label: '사용자 정의' },
  ];

  const httpMethods = ['GET', 'POST', 'PUT', 'DELETE'];

  // 도구 목록 로드
  useEffect(() => {
    if (isOpen) {
      loadTools();
    }
  }, [isOpen]);

  const loadTools = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const loadedTools = await toolAPI.getTools();
      onUpdateTools(loadedTools);
    } catch (error) {
      console.error('Failed to load tools:', error);
      setError('도구 목록을 불러오는데 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    
    if (!formData.name.trim()) {
      errors.name = '도구 이름은 필수입니다.';
    }
    
    if (!formData.apiUrl.trim()) {
      errors.apiUrl = 'API URL은 필수입니다.';
    } else {
      try {
        new URL(formData.apiUrl);
      } catch {
        errors.apiUrl = '유효한 URL을 입력해주세요.';
      }
    }
    
    // 파라미터 유효성 검사 (재귀적으로 처리)
    const validateParameters = (params: ToolParameter[], prefix: string = 'param') => {
      params.forEach((param, index) => {
        const key = `${prefix}_${index}`;
        if (!param.name.trim()) {
          errors[`${key}_name`] = '파라미터 이름은 필수입니다.';
        }
        if (!param.description.trim()) {
          errors[`${key}_desc`] = '파라미터 설명은 필수입니다.';
        }
        
        // 중첩된 속성 검사
        if (param.type === 'object' && param.properties) {
          validateParameters(param.properties, `${key}_props`);
        }
        if (param.type === 'array' && param.items?.type === 'object' && param.items.properties) {
          validateParameters(param.items.properties, `${key}_items_props`);
        }
      });
    };
    
    validateParameters(formData.parameters);
    
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreate = () => {
    setIsCreating(true);
    setEditingTool(null);
    setFormData({
      name: '',
      description: '',
      category: 'custom',
      enabled: true,
      apiUrl: '',
      method: 'GET',
      headers: {},
      parameters: [],
    });
    setValidationErrors({});
  };

  const handleEdit = (tool: Tool) => {
    setEditingTool(tool);
    setIsCreating(false);
    setFormData({
      name: tool.name,
      description: tool.description,
      category: tool.category,
      enabled: tool.enabled,
      apiUrl: tool.apiUrl,
      method: tool.method,
      headers: tool.headers || {},
      parameters: tool.parameters || [],
    });
    setValidationErrors({});
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setIsSaving(true);
    setError(null);

    try {
      if (isCreating) {
        // 새 도구 생성
        const createdTool = await toolAPI.createTool({
          name: formData.name,
          description: formData.description,
          category: formData.category,
          enabled: formData.enabled,
          apiUrl: formData.apiUrl,
          method: formData.method,
          headers: formData.headers,
          parameters: formData.parameters,
        });
        // 생성 후 전체 목록 다시 불러오기
        await loadTools();
      } else if (editingTool) {
        // 도구 수정
        const updatedTool = await toolAPI.updateTool(editingTool.id, {
          name: formData.name,
          description: formData.description,
          category: formData.category,
          enabled: formData.enabled,
          apiUrl: formData.apiUrl,
          method: formData.method,
          headers: formData.headers,
          parameters: formData.parameters,
        });
        // 수정 후 전체 목록 다시 불러오기
        await loadTools();
      }

      // 폼 초기화
      setIsCreating(false);
      setEditingTool(null);
      setFormData({
        name: '',
        description: '',
        category: 'custom',
        enabled: true,
        apiUrl: '',
        method: 'GET',
        headers: {},
        parameters: [],
      });
      setValidationErrors({});
    } catch (error) {
      console.error('Failed to save tool:', error);
      setError('도구 저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (toolId: string) => {
    if (window.confirm('정말로 이 도구를 삭제하시겠습니까?')) {
      try {
        await toolAPI.deleteTool(toolId);
        // 삭제 후 전체 목록 다시 불러오기
        await loadTools();
      } catch (error) {
        console.error('Failed to delete tool:', error);
        setError('도구 삭제에 실패했습니다.');
      }
    }
  };

  const handleToggleEnabled = async (toolId: string) => {
    const tool = tools.find(t => t.id === toolId);
    if (!tool) return;

    try {
      const updatedTool = await toolAPI.toggleToolEnabled(toolId, !tool.enabled);
      // 상태 변경 후 전체 목록 다시 불러오기
      await loadTools();
    } catch (error) {
      console.error('Failed to toggle tool:', error);
      setError('도구 상태 변경에 실패했습니다.');
    }
  };

  const handleCancel = () => {
    setIsCreating(false);
    setEditingTool(null);
    setFormData({
      name: '',
      description: '',
      category: 'custom',
      enabled: true,
      apiUrl: '',
      method: 'GET',
      headers: {},
      parameters: [],
    });
    setValidationErrors({});
  };

  const handleParametersChange = (parameters: ToolParameter[]) => {
    setFormData({ ...formData, parameters });
  };

  if (!isOpen) return null;

  return (
    <div className="tools-manager-overlay">
      <div className="tools-manager-panel">
        <div className="tools-manager-header">
          <h2>도구 관리</h2>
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

          {/* 도구 목록 */}
          {!isCreating && !editingTool && (
            <>
              <div className="tools-list-header">
                <h3>도구 목록</h3>
                <button onClick={handleCreate} className="add-tool-btn">
                  <Plus size={20} />
                  새 도구 추가
                </button>
              </div>

              <div className="tools-list">
                {isLoading ? (
                  <div className="loading-state">
                    <Loader className="spinner" size={32} />
                    <p>도구 목록을 불러오는 중...</p>
                  </div>
                ) : tools.length === 0 ? (
                  <div className="empty-tools">
                    <p>등록된 도구가 없습니다.</p>
                    <p>새 도구를 추가해보세요!</p>
                  </div>
                ) : (
                  tools.map(tool => (
                    <div key={tool.id} className={`tool-item ${!tool.enabled ? 'disabled' : ''}`}>
                      <div className="tool-info">
                        <h4>{tool.name}</h4>
                        <p>{tool.description}</p>
                        <div className="tool-meta">
                          <span className="tool-category">{categories.find(c => c.value === tool.category)?.label}</span>
                          <span className="tool-method">{tool.method}</span>
                          <span className="tool-url">{tool.apiUrl}</span>
                        </div>
                      </div>
                      <div className="tool-actions">
                        <label className="toggle-switch">
                          <input
                            type="checkbox"
                            checked={tool.enabled}
                            onChange={() => handleToggleEnabled(tool.id)}
                          />
                          <span className="toggle-slider"></span>
                        </label>
                        <button
                          className="tool-action-btn"
                          onClick={() => handleEdit(tool)}
                          title="편집"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          className="tool-action-btn delete"
                          onClick={() => handleDelete(tool.id)}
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

          {/* 도구 생성/편집 폼 */}
          {(isCreating || editingTool) && (
            <div className="tool-form">
              <h3>{isCreating ? '새 도구 추가' : '도구 편집'}</h3>
              
              <div className="form-group">
                <label>도구 이름 <span className="required">*</span></label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="도구 이름을 입력하세요"
                  className={validationErrors.name ? 'error' : ''}
                  autoFocus
                />
                {validationErrors.name && (
                  <span className="error-message">
                    <AlertCircle size={14} /> {validationErrors.name}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label>설명</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="도구에 대한 설명을 입력하세요"
                  rows={3}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>카테고리</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as Tool['category'] })}
                  >
                    {categories.map(cat => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>HTTP 메소드</label>
                  <select
                    value={formData.method}
                    onChange={(e) => setFormData({ ...formData, method: e.target.value as Tool['method'] })}
                  >
                    {httpMethods.map(method => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>API URL <span className="required">*</span></label>
                <input
                  type="url"
                  value={formData.apiUrl}
                  onChange={(e) => setFormData({ ...formData, apiUrl: e.target.value })}
                  placeholder="https://api.example.com/endpoint"
                  className={validationErrors.apiUrl ? 'error' : ''}
                />
                {validationErrors.apiUrl && (
                  <span className="error-message">
                    <AlertCircle size={14} /> {validationErrors.apiUrl}
                  </span>
                )}
              </div>

              <div className="form-section">
                <div className="section-header">
                  <h4>파라미터</h4>
                </div>
                
                <ParameterEditor
                  parameters={formData.parameters}
                  onChange={handleParametersChange}
                  validationErrors={validationErrors}
                />
              </div>

              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={formData.enabled}
                    onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                  />
                  활성화
                </label>
              </div>

              <div className="form-actions">
                <button onClick={handleCancel} className="cancel-btn">
                  취소
                </button>
                <button onClick={handleSave} className="save-btn" disabled={isSaving}>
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

export default ToolsManager;