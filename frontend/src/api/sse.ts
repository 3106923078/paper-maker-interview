import { API_BASE, TOKEN_KEY } from './http';
import type { ModelId, SearchReference } from '../types';

export type ChatStreamEvent =
  | { type: 'meta'; sessionId: number; title?: string | null }
  | { type: 'search'; results: SearchReference[] }
  | { type: 'reasoning'; delta: string }
  | { type: 'message'; delta: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

export interface ChatStreamRequest {
  sessionId: number | null;
  content: string;
  model: ModelId;
  thinking: boolean;
  search: boolean;
}

export class StreamHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'StreamHttpError';
    this.status = status;
  }
}

/**
 * 基于 fetch + ReadableStream 的 SSE 客户端。
 * EventSource 不支持 POST 与自定义 Header，因此手写解析 `data: {json}\n\n` 帧。
 */
export async function postChatStream(
  body: ChatStreamRequest,
  onEvent: (event: ChatStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let msg = `请求失败（${response.status}）`;
    try {
      const data = (await response.json()) as { message?: string };
      if (data?.message) msg = data.message;
    } catch {
      // 忽略非 JSON 错误体
    }
    if (response.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('ds_user');
      window.dispatchEvent(new Event('ds:unauthorized'));
    }
    throw new StreamHttpError(response.status, msg);
  }

  if (!response.body) {
    throw new Error('当前浏览器不支持流式响应');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const handleFrame = (raw: string) => {
    const dataLines: string[] = [];
    for (const line of raw.split('\n')) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).replace(/^ /, ''));
      }
    }
    if (!dataLines.length) return;
    const payload = dataLines.join('\n').trim();
    if (!payload) return;
    try {
      onEvent(JSON.parse(payload) as ChatStreamEvent);
    } catch {
      // 忽略无法解析的帧
    }
  };

  try {
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let sep = buffer.indexOf('\n\n');
      while (sep !== -1) {
        const raw = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        handleFrame(raw);
        sep = buffer.indexOf('\n\n');
      }
    }
    buffer += decoder.decode().replace(/\r\n/g, '\n');
    if (buffer.trim()) handleFrame(buffer);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
}
