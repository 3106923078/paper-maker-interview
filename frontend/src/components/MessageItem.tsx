import { useState } from 'react';
import { CheckOutlined, CopyOutlined, RobotOutlined } from '@ant-design/icons';
import type { ChatMessage } from '../types';
import MarkdownRenderer from './MarkdownRenderer';
import ReasoningPanel from './ReasoningPanel';
import SearchCards from './SearchCards';

const MODEL_LABELS: Record<string, string> = {
  'deepseek-v4-flash': 'DeepSeek V4 Flash',
  'deepseek-v4-pro': 'DeepSeek V4 Pro',
};

interface MessageItemProps {
  message: ChatMessage;
}

export default function MessageItem({ message }: MessageItemProps) {
  const [copied, setCopied] = useState(false);

  if (message.role === 'user') {
    return (
      <div className="msg-row msg-user">
        <div className="msg-user-bubble">{message.content}</div>
      </div>
    );
  }

  const streaming = Boolean(message.streaming);
  const hasReasoning = Boolean(message.reasoning);
  const hasContent = Boolean(message.content);
  const hasSearch = Boolean(message.searchResults?.length);
  const thinking = streaming && !hasContent;
  const waiting = streaming && !hasContent && !hasReasoning && !hasSearch;

  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // 忽略复制失败
    }
  };

  return (
    <div className="msg-row msg-assistant">
      <div className="msg-avatar">
        <RobotOutlined />
      </div>
      <div className="msg-main">
        {hasSearch && <SearchCards results={message.searchResults!} />}

        {hasReasoning && <ReasoningPanel reasoning={message.reasoning || ''} thinking={thinking} />}

        {waiting && (
          <div className="typing-indicator" aria-label="正在生成">
            <span />
            <span />
            <span />
          </div>
        )}

        {hasContent && (
          <div className="msg-content">
            <MarkdownRenderer content={message.content} />
            {streaming && <span className="stream-cursor" aria-hidden="true" />}
          </div>
        )}

        {message.error && (
          <div className="msg-error">{message.errorMessage || '生成失败，请稍后重试'}</div>
        )}

        {!streaming && (
          <div className="msg-footer">
            {message.model && (
              <span className="msg-model-tag">{MODEL_LABELS[message.model] || message.model}</span>
            )}
            {message.interrupted && <span className="msg-tag msg-tag-warn">已停止生成</span>}
            {message.error && <span className="msg-tag msg-tag-error">生成异常</span>}
            {hasContent && !message.error && (
              <button type="button" className="msg-copy-btn" onClick={copyAnswer}>
                {copied ? <CheckOutlined /> : <CopyOutlined />}
                <span>{copied ? '已复制' : '复制'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
