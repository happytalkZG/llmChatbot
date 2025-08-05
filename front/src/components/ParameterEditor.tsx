import React from 'react';
import { Plus, Trash2, ChevronDown, ChevronRight, AlertCircle } from 'lucide-react';
import type { ToolParameter } from '../types/tool';

interface ParameterEditorProps {
  parameters: ToolParameter[];
  onChange: (parameters: ToolParameter[]) => void;
  validationErrors?: Record<string, string>;
  prefix?: string;
  level?: number;
}

const ParameterEditor: React.FC<ParameterEditorProps> = ({
  parameters,
  onChange,
  validationErrors = {},
  prefix = '',
  level = 0
}) => {
  const [expandedParams, setExpandedParams] = React.useState<Set<number>>(new Set());

  const parameterTypes = [
    { value: 'string', label: '문자열' },
    { value: 'number', label: '숫자' },
    { value: 'boolean', label: '불린' },
    { value: 'object', label: '객체' },
    { value: 'array', label: '배열' },
  ];

  const handleAddParameter = () => {
    onChange([
      ...parameters,
      {
        name: '',
        type: 'string',
        description: '',
        required: false,
        defaultValue: '',
      },
    ]);
  };

  const handleUpdateParameter = (index: number, field: keyof ToolParameter, value: any) => {
    const updatedParams = [...parameters];
    updatedParams[index] = { ...updatedParams[index], [field]: value };
    
    // 타입이 object나 array로 변경되면 properties/items 초기화
    if (field === 'type') {
      if (value === 'object') {
        updatedParams[index].properties = [];
        delete updatedParams[index].items;
      } else if (value === 'array') {
        updatedParams[index].items = { type: 'string' };
        delete updatedParams[index].properties;
      } else {
        delete updatedParams[index].properties;
        delete updatedParams[index].items;
      }
    }
    
    onChange(updatedParams);
  };

  const handleRemoveParameter = (index: number) => {
    onChange(parameters.filter((_, i) => i !== index));
  };

  const handleUpdateNestedProperties = (index: number, properties: ToolParameter[]) => {
    const updatedParams = [...parameters];
    updatedParams[index] = { ...updatedParams[index], properties };
    onChange(updatedParams);
  };

  const handleUpdateArrayItemType = (index: number, type: string) => {
    const updatedParams = [...parameters];
    updatedParams[index] = {
      ...updatedParams[index],
      items: { ...updatedParams[index].items, type: type as any }
    };
    onChange(updatedParams);
  };

  const handleUpdateArrayItemProperties = (index: number, properties: ToolParameter[]) => {
    const updatedParams = [...parameters];
    updatedParams[index] = {
      ...updatedParams[index],
      items: { ...updatedParams[index].items, properties }
    };
    onChange(updatedParams);
  };

  const toggleExpanded = (index: number) => {
    const newExpanded = new Set(expandedParams);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedParams(newExpanded);
  };

  return (
    <div className={`parameter-editor level-${level}`}>
      {level === 0 && (
        <div className="param-editor-header">
          <button type="button" onClick={handleAddParameter} className="add-param-btn">
            <Plus size={16} /> 파라미터 추가
          </button>
        </div>
      )}

      {parameters.length === 0 && level === 0 ? (
        <p className="no-params">파라미터가 없습니다. 필요한 경우 추가해주세요.</p>
      ) : (
        <div className="parameters-list">
          {parameters.map((param, index) => {
            const paramKey = prefix ? `${prefix}_${index}` : `param_${index}`;
            const isExpanded = expandedParams.has(index);
            const hasNestedContent = param.type === 'object' || (param.type === 'array' && param.items?.type === 'object');

            return (
              <div key={index} className="parameter-item">
                <div className="param-main">
                  {hasNestedContent && (
                    <button
                      type="button"
                      className="expand-btn"
                      onClick={() => toggleExpanded(index)}
                    >
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                  )}
                  
                  <div className="param-fields">
                    <div className="form-group">
                      <label>이름 <span className="required">*</span></label>
                      <input
                        type="text"
                        value={param.name}
                        onChange={(e) => handleUpdateParameter(index, 'name', e.target.value)}
                        placeholder="파라미터 이름"
                        className={validationErrors[`${paramKey}_name`] ? 'error' : ''}
                      />
                    </div>
                    
                    <div className="form-group">
                      <label>타입</label>
                      <select
                        value={param.type}
                        onChange={(e) => handleUpdateParameter(index, 'type', e.target.value)}
                      >
                        {parameterTypes.map(type => (
                          <option key={type.value} value={type.value}>
                            {type.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="form-group">
                      <label>설명 <span className="required">*</span></label>
                      <input
                        type="text"
                        value={param.description}
                        onChange={(e) => handleUpdateParameter(index, 'description', e.target.value)}
                        placeholder="파라미터 설명"
                        className={validationErrors[`${paramKey}_desc`] ? 'error' : ''}
                      />
                    </div>
                    
                    {param.type !== 'object' && param.type !== 'array' && (
                      <div className="form-group">
                        <label>기본값</label>
                        <input
                          type="text"
                          value={param.defaultValue || ''}
                          onChange={(e) => handleUpdateParameter(index, 'defaultValue', e.target.value)}
                          placeholder="기본값 (선택)"
                        />
                      </div>
                    )}
                    
                    <div className="form-group checkbox-group">
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={param.required}
                          onChange={(e) => handleUpdateParameter(index, 'required', e.target.checked)}
                        />
                        필수
                      </label>
                    </div>
                    
                    <button
                      type="button"
                      onClick={() => handleRemoveParameter(index)}
                      className="remove-param-btn"
                      title="파라미터 삭제"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                {/* 에러 메시지 */}
                {(validationErrors[`${paramKey}_name`] || validationErrors[`${paramKey}_desc`]) && (
                  <div className="param-errors">
                    {validationErrors[`${paramKey}_name`] && (
                      <span className="error-message">
                        <AlertCircle size={14} /> {validationErrors[`${paramKey}_name`]}
                      </span>
                    )}
                    {validationErrors[`${paramKey}_desc`] && (
                      <span className="error-message">
                        <AlertCircle size={14} /> {validationErrors[`${paramKey}_desc`]}
                      </span>
                    )}
                  </div>
                )}

                {/* 중첩된 속성들 */}
                {isExpanded && (
                  <div className="nested-params">
                    {param.type === 'object' && (
                      <div className="nested-section">
                        <div className="nested-header">
                          <h5>객체 속성</h5>
                          <button
                            type="button"
                            onClick={() => handleUpdateNestedProperties(index, [
                              ...(param.properties || []),
                              {
                                name: '',
                                type: 'string',
                                description: '',
                                required: false,
                                defaultValue: '',
                              }
                            ])}
                            className="add-nested-btn"
                          >
                            <Plus size={14} /> 속성 추가
                          </button>
                        </div>
                        <ParameterEditor
                          parameters={param.properties || []}
                          onChange={(props) => handleUpdateNestedProperties(index, props)}
                          validationErrors={validationErrors}
                          prefix={`${paramKey}_props`}
                          level={level + 1}
                        />
                      </div>
                    )}

                    {param.type === 'array' && (
                      <div className="nested-section">
                        <div className="nested-header">
                          <h5>배열 아이템 타입</h5>
                        </div>
                        <div className="array-item-type">
                          <select
                            value={param.items?.type || 'string'}
                            onChange={(e) => handleUpdateArrayItemType(index, e.target.value)}
                          >
                            <option value="string">문자열</option>
                            <option value="number">숫자</option>
                            <option value="boolean">불린</option>
                            <option value="object">객체</option>
                          </select>
                        </div>
                        
                        {param.items?.type === 'object' && (
                          <div className="array-object-props">
                            <div className="nested-header">
                              <h5>객체 속성</h5>
                              <button
                                type="button"
                                onClick={() => handleUpdateArrayItemProperties(index, [
                                  ...(param.items?.properties || []),
                                  {
                                    name: '',
                                    type: 'string',
                                    description: '',
                                    required: false,
                                    defaultValue: '',
                                  }
                                ])}
                                className="add-nested-btn"
                              >
                                <Plus size={14} /> 속성 추가
                              </button>
                            </div>
                            <ParameterEditor
                              parameters={param.items?.properties || []}
                              onChange={(props) => handleUpdateArrayItemProperties(index, props)}
                              validationErrors={validationErrors}
                              prefix={`${paramKey}_items_props`}
                              level={level + 1}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {level > 0 && parameters.length > 0 && (
        <button
          type="button"
          onClick={handleAddParameter}
          className="add-nested-param-btn"
        >
          <Plus size={14} /> 속성 추가
        </button>
      )}
    </div>
  );
};

export default ParameterEditor;