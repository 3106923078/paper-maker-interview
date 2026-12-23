import { useCallback, useEffect, useRef, useState } from 'react';
import { App as AntdApp, Spin } from 'antd';
import { MenuOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '../api/http';
import {
  apiDeleteSession,
  apiGetMessages,
  apiListSessions,
  apiRenameSession,
} from '../api/sessions';
import { postChatStream, StreamHttpError } from '../api/sse';
import type { ChatStreamEvent } from '../api/sse';
import Sidebar from '../components/Sidebar';
import Welcome from '../components/Welcome';
import MessageItem from '../components/MessageItem';
import Composer from '../components/Composer';
import { useAuth } from '../context/AuthContext';
import type { ChatMessage, ModelId, SessionItem } from '../types';

const MODEL_KEY = 'ds_model';
const LAST_SESSION_KEY = 'ds_last_session';

function readStoredModel(): ModelId {
  const raw = localStorage.getItem(MODEL_KEY);
  return raw === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-v4-flash';
}

export default function ChatPage() {
  const { user, logout } = useAuth();
  const { message } = AntdApp.useApp();

  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [currentSessionId, setCurrentSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [model, setModel] = useState<ModelId>(readStoredModel);
  const [thinking, setThinking] = useState(false);
  const [search, setSearch] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const streamingRef = useRef(false);
  const currentSessionRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollIntentRef = useRef<'bottom' | null>('bottom');

  const refreshSessions = useCallback(async (): Promise<SessionItem[]> => {
    try {
      const list = await apiListSessions();
      setSessions(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const resetToNewChat = useCallback(() => {
    currentSessionRef.current = null;
    setCurrentSessionId(null);
    setMessages([]);
    setHistoryLoading(false);
    localStorage.removeItem(LAST_SESSION_KEY);
  }, []);

  const selectSession = useCallback(
    async (id: number) => {
      if (streamingRef.current) {
        message.warning('当前正在生成回答，请先停止生成');
        return;
      }
      setSidebarOpen(false);
      currentSessionRef.current = id;
      setCurrentSessionId(id);
      localStorage.setItem(LAST_SESSION_KEY, String(id));
      setHistoryLoading(true);
      scrollIntentRef.current = 'bottom';
      try {
        const list = await apiGetMessages(id);
        if (currentSessionRef.current === id) {
          setMessages(list);
        }
      } catch (err) {
        if (currentSessionRef.current === id) {
          message.error(apiErrorMessage(err, '加载历史消息失败'));
          resetToNewChat();
          void refreshSessions();
        }
      } finally {
        if (currentSessionRef.current === id) {
          setHistoryLoading(false);
        }
      }
    },
    [message, refreshSessions, resetToNewChat],
  );

  // 首次进入：加载会话列表，并恢复上次打开的会话（或最近一个）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await apiListSessions();
        if (cancelled) return;
        setSessions(list);
        const stored = Number(localStorage.getItem(LAST_SESSION_KEY));
        const target = list.find((s) => s.id === stored) ?? list[0] ?? null;
        if (target) {
          void selectSession(target.id);
        }
      } catch (err) {
        if (!cancelled) message.error(apiErrorMessage(err, '加载会话列表失败'));
      } finally {
        if (!cancelled) setSessionsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 自动滚动到底部（用户手动上翻浏览时不强制打断）
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 180;
    if (scrollIntentRef.current === 'bottom' || nearBottom) {
      el.scrollTop = el.scrollHeight;
      scrollIntentRef.current = null;
    }
  }, [messages, historyLoading]);

  const handleNewChat = useCallback(() => {
    if (streamingRef.current) {
      message.warning('当前正在生成回答，请先停止生成');
      return;
    }
    resetToNewChat();
    setSidebarOpen(false);
  }, [message, resetToNewChat]);

  const handleModelChange = (next: ModelId) => {
    setModel(next);
    localStorage.setItem(MODEL_KEY, next);
  };

  const handleRename = useCallback(async (id: number, title: string) => {
    try {
      const updated = await apiRenameSession(id, title);
      setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
    } catch (err) {
      throw new Error(apiErrorMessage(err, '重命名失败'));
    }
  }, []);

  const handleDelete = useCallback(
    async (id: number) => {
      if (streamingRef.current && currentSessionRef.current === id) {
        throw new Error('当前会话正在生成回答，请先停止生成');
      }
      try {
        await apiDeleteSession(id);
      } catch (err) {
        throw new Error(apiErrorMessage(err, '删除失败'));
      }
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (currentSessionRef.current === id) {
        resetToNewChat();
      }
    },
    [resetToNewChat],
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleSend = useCallback(
    async (raw: string): Promise<boolean> => {
      const content = raw.trim();
      if (!content || streamingRef.current || historyLoading) return false;
      if (!user) return false;

      const snapshot = messages;
      const controller = new AbortController();
      abortRef.current = controller;
      streamingRef.current = true;
      setStreaming(true);
      scrollIntentRef.current = 'bottom';

      const userMessage: ChatMessage = { role: 'user', content };
      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: '',
        reasoning: '',
        searchResults: null,
        model,
        streaming: true,
        interrupted: false,
        error: false,
      };
      setMessages([...snapshot, userMessage, assistantMessage]);

      const patchAssistant = (updater: (m: ChatMessage) => ChatMessage) => {
        setMessages((prev) => {
          if (!prev.length) return prev;
          const last = prev[prev.length - 1];
          if (last.role !== 'assistant') return prev;
          const next = prev.slice();
          next[next.length - 1] = updater(last);
          return next;
        });
      };

      let gotMeta = false;
      let abortedByUser = false;
      let failedBeforeMeta = false;
      const isPro = model === 'deepseek-v4-pro';
      const effectiveThinking = isPro || thinking;

      const onEvent = (event: ChatStreamEvent) => {
        switch (event.type) {
          case 'meta': {
            gotMeta = true;
            if (currentSessionRef.current === null) {
              currentSessionRef.current = event.sessionId;
              setCurrentSessionId(event.sessionId);
              localStorage.setItem(LAST_SESSION_KEY, String(event.sessionId));
              void refreshSessions();
            }
            break;
          }
          case 'search': {
            patchAssistant((m) => ({ ...m, searchResults: event.results }));
            break;
          }
          case 'reasoning': {
            patchAssistant((m) => ({ ...m, reasoning: (m.reasoning || '') + event.delta }));
            break;
          }
          case 'message': {
            patchAssistant((m) => ({ ...m, content: m.content + event.delta }));
            break;
          }
          case 'error': {
            patchAssistant((m) => ({ ...m, error: true, errorMessage: event.message }));
            break;
          }
          case 'done':
            break;
          default:
            break;
        }
      };

      try {
        await postChatStream(
          {
            sessionId: currentSessionRef.current,
            content,
            model,
            thinking: effectiveThinking,
            search,
          },
          onEvent,
          controller.signal,
        );
      } catch (err) {
        const isAbort =
          controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError');
        if (isAbort) {
          abortedByUser = true;
        } else if (!gotMeta) {
          failedBeforeMeta = true;
          const msg = err instanceof StreamHttpError ? err.message : apiErrorMessage(err, '发送失败');
          message.error(msg);
          setMessages(snapshot);
        } else {
          const msg = err instanceof StreamHttpError ? err.message : apiErrorMessage(err, '生成失败，请稍后重试');
          patchAssistant((m) => ({ ...m, error: true, errorMessage: msg, streaming: false }));
        }
      } finally {
        if (!failedBeforeMeta) {
          patchAssistant((m) => ({
            ...m,
            streaming: false,
            interrupted: abortedByUser ? true : m.interrupted,
          }));
        }
        streamingRef.current = false;
        abortRef.current = null;
        setStreaming(false);
        if (gotMeta) {
          scrollIntentRef.current = 'bottom';
          void refreshSessions();
        }
      }
      return !failedBeforeMeta;
    },
    [historyLoading, message, messages, model, refreshSessions, search, thinking, user],
  );

  const activeSession = sessions.find((s) => s.id === currentSessionId);
  const isPro = model === 'deepseek-v4-pro';

  return (
    <div className="chat-layout">
      <Sidebar
        open={sidebarOpen}
        sessions={sessions}
        loading={sessionsLoading}
        currentSessionId={currentSessionId}
        user={user}
        onClose={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelect={(id) => void selectSession(id)}
        onRename={handleRename}
        onDelete={handleDelete}
        onLogout={logout}
      />

      <main className="chat-main">
        <header className="chat-header">
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(true)}
            aria-label="打开侧边栏"
          >
            <MenuOutlined />
          </button>
          <div className="chat-header-title">{activeSession?.title || '新对话'}</div>
          <div className="chat-header-model">
            <ThunderboltOutlined />
            <span>{isPro ? 'DeepSeek V4 Pro' : 'DeepSeek V4 Flash'}</span>
          </div>
        </header>

        <div className="chat-scroll" ref={scrollRef}>
          {historyLoading ? (
            <div className="history-loading">
              <Spin />
            </div>
          ) : messages.length === 0 ? (
            <Welcome onPick={(text) => void handleSend(text)} />
          ) : (
            <div className="message-list">
              {messages.map((m, index) => (
                <MessageItem key={m.id ?? `${m.role}-${index}`} message={m} />
              ))}
            </div>
          )}
        </div>

        <Composer
          streaming={streaming}
          model={model}
          thinking={thinking}
          search={search}
          onModelChange={handleModelChange}
          onToggleThinking={setThinking}
          onToggleSearch={setSearch}
          onSend={handleSend}
          onStop={handleStop}
        />
      </main>
    </div>
  );
}
