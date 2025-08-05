import React from 'react';
import { Settings as SettingsIcon, X } from 'lucide-react';
import type { LLMSettings } from '../types/chat';

interface SettingsProps {
  settings: LLMSettings;
  onUpdateSettings: (settings: LLMSettings) => void;
  isOpen: boolean;
  onClose: () => void;
}

const Settings: React.FC<SettingsProps> = ({
  settings,
  onUpdateSettings,
  isOpen,
  onClose,
}) => {
  const handleChange = (field: keyof LLMSettings, value: any) => {
    onUpdateSettings({
      ...settings,
      [field]: value,
    });
  };

  const availableModels = [
    'gpt-4',
    'gpt-4-turbo',
    'gpt-3.5-turbo',
    'claude-3-opus',
    'claude-3-sonnet',
    'claude-3-haiku',
  ];

  if (!isOpen) return null;

  return (
    <div className="settings-overlay">
      <div className="settings-panel">
        <div className="settings-header">
          <h2>
            <SettingsIcon size={24} />
            LLM 설정
          </h2>
          <button onClick={onClose} className="close-button">
            <X size={24} />
          </button>
        </div>

        <div className="settings-content">
          <div className="settings-section">
            <h3>모델 선택</h3>
            <select
              value={settings.model}
              onChange={(e) => handleChange('model', e.target.value)}
              className="model-select"
            >
              {availableModels.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>
          </div>

          <div className="settings-section">
            <h3>생성 설정</h3>
            <div className="setting-item">
              <label>
                Temperature (창의성)
                <span className="value">{settings.temperature}</span>
              </label>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={settings.temperature}
                onChange={(e) =>
                  handleChange('temperature', parseFloat(e.target.value))
                }
              />
            </div>

            <div className="setting-item">
              <label>
                Max Tokens (최대 토큰)
                <span className="value">{settings.maxTokens}</span>
              </label>
              <input
                type="range"
                min="100"
                max="4000"
                step="100"
                value={settings.maxTokens}
                onChange={(e) =>
                  handleChange('maxTokens', parseInt(e.target.value))
                }
              />
            </div>

            <div className="setting-item">
              <label>
                Top P (정확도)
                <span className="value">{settings.topP}</span>
              </label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={settings.topP}
                onChange={(e) =>
                  handleChange('topP', parseFloat(e.target.value))
                }
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;