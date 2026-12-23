import { useRef, useState } from 'react';
import { Button, Input, Select, Tooltip } from 'antd';
import {
  ArrowUpOutlined,
  BulbOutlined,
  GlobalOutlined,
  LoadingOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import type { ModelId } from '../types';

const MODEL_OPTIONS: { value: ModelId; label: string; desc: string }[] = [
  { value: 'deepseek-v4-flash', label: 'DeepSeek V4 Flash', desc: '快速响应 · 日常问答' },
  { value: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', desc: '深度推理 · 复杂任务' },
];

interface ComposerProps {
  streaming: boolean;
  model: ModelId;
  thinking: boolean;
  search: boolean;
  onModelChange: (model: ModelId) => void;
  onToggleThinking: (value: boolean) => void;
  onToggleSearch: (value: boolean) => void;
  onSend: (content: string) => Promise<boolean>;
  onStop: () => void;
}

export default function Composer({
  streaming,
  model,
  thinking,
  search,
  onModelChange,
  onToggleThinking,
  onToggleSearch,
  onSend,
  onStop,
}: ComposerProps) {
  const [value, setValue] = useState('');
  const composingRef = useRef(false);
  const isPro = model === 'deepseek-v4-pro';
  const thinkingActive = isPro || thinking;

  const submit = async () => {
    const text = value.trim();
    if (!text || streaming) return;
    setValue('');
    const ok = await onSend(text);
    if (!ok) {
      setValue((prev) => prev || text);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const native = e.nativeEvent as KeyboardEvent;
    // 中文输入法合成期间按 Enter 仅用于上屏，不发送消息
    if (composingRef.current || native.isComposing || native.keyCode === 229) return;
    e.preventDefault();
    void submit();
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        <Input.TextArea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          placeholder="给 DeepSeek 发送消息，Enter 发送，Shift + Enter 换行"
          autoSize={{ minRows: 1, maxRows: 6 }}
          variant="borderless"
          className="composer-input"
          maxLength={4000}
          autoFocus
        />

        <div className="composer-toolbar">
          <div className="composer-tools-left">
            <Select<ModelId>
              value={model}
              onChange={onModelChange}
              variant="borderless"
              size="small"
              className="model-select"
              popupMatchSelectWidth={false}
              suffixIcon={<ThunderboltOutlined />}
              options={MODEL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              optionRender={(option) => {
                const meta = MODEL_OPTIONS.find((m) => m.value === option.value);
                return (
                  <div className="model-option-dropdown">
                    <span className="model-option-name">{meta?.label}</span>
                    <span className="model-option-desc">{meta?.desc}</span>
                  </div>
                );
              }}
            />

            <Tooltip title={isPro ? 'V4 Pro 已内置深度思考，无法关闭' : '开启后先展示思考过程，再输出回答'}>
              <button
                type="button"
                className={`tool-toggle${thinkingActive ? ' active' : ''}${isPro ? ' locked' : ''}`}
                disabled={isPro}
                onClick={() => onToggleThinking(!thinking)}
                aria-pressed={thinkingActive}
              >
                <BulbOutlined />
                <span>深度思考</span>
              </button>
            </Tooltip>

            <Tooltip title={search ? '已开启联网搜索，回答前会展示搜索来源' : '开启后先搜索相关资料再回答'}>
              <button
                type="button"
                className={`tool-toggle${search ? ' active' : ''}`}
                onClick={() => onToggleSearch(!search)}
                aria-pressed={search}
              >
                <GlobalOutlined />
                <span>联网搜索</span>
              </button>
            </Tooltip>
          </div>

          <div className="composer-tools-right">
            {streaming ? (
              <Tooltip title="停止生成">
                <Button
                  type="primary"
                  shape="circle"
                  className="send-btn stop-btn"
                  icon={<LoadingOutlined spin />}
                  onClick={onStop}
                  aria-label="停止生成"
                />
              </Tooltip>
            ) : (
              <Tooltip title="发送消息 (Enter)">
                <Button
                  type="primary"
                  shape="circle"
                  className="send-btn"
                  icon={<ArrowUpOutlined />}
                  onClick={() => void submit()}
                  disabled={!value.trim()}
                  aria-label="发送消息"
                />
              </Tooltip>
            )}
          </div>
        </div>
      </div>
      <div className="composer-disclaimer">内容由 AI 生成，请仔细甄别</div>
    </div>
  );
}
