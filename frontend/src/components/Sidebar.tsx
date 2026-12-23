import { useRef, useState } from 'react';
import { App as AntdApp, Avatar, Dropdown, Input, Skeleton, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import {
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  LogoutOutlined,
  MoreOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import type { SessionItem, User } from '../types';

interface SidebarProps {
  open: boolean;
  sessions: SessionItem[];
  loading: boolean;
  currentSessionId: number | null;
  user: User | null;
  onClose: () => void;
  onNewChat: () => void;
  onSelect: (id: number) => void;
  onRename: (id: number, title: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onLogout: () => void;
}

export default function Sidebar({
  open,
  sessions,
  loading,
  currentSessionId,
  user,
  onClose,
  onNewChat,
  onSelect,
  onRename,
  onDelete,
  onLogout,
}: SidebarProps) {
  const { message, modal } = AntdApp.useApp();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const committingRef = useRef(false);

  const startRename = (session: SessionItem) => {
    setEditingId(session.id);
    setDraft(session.title);
    committingRef.current = false;
  };

  const cancelRename = () => {
    committingRef.current = true;
    setEditingId(null);
    setDraft('');
  };

  const commitRename = async (session: SessionItem) => {
    if (committingRef.current) return;
    committingRef.current = true;
    const nextTitle = draft.trim();
    setEditingId(null);
    if (!nextTitle || nextTitle === session.title) {
      setDraft('');
      return;
    }
    try {
      await onRename(session.id, nextTitle.slice(0, 50));
    } catch (err) {
      message.error(err instanceof Error ? err.message : '重命名失败');
    } finally {
      setDraft('');
    }
  };

  const confirmDelete = (session: SessionItem) => {
    modal.confirm({
      title: '删除会话',
      content: `确定要删除「${session.title}」吗？删除后会话中的所有消息将无法恢复。`,
      okText: '删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      centered: true,
      onOk: async () => {
        try {
          await onDelete(session.id);
          message.success('会话已删除');
          if (editingId === session.id) setEditingId(null);
        } catch (err) {
          message.error(err instanceof Error ? err.message : '删除失败');
          throw err;
        }
      },
    });
  };

  const menuFor = (session: SessionItem): MenuProps => ({
    items: [
      {
        key: 'rename',
        icon: <EditOutlined />,
        label: '重命名',
        onClick: () => startRename(session),
      },
      {
        key: 'delete',
        icon: <DeleteOutlined />,
        label: '删除',
        danger: true,
        onClick: () => confirmDelete(session),
      },
    ],
  });

  return (
    <>
      {open && <div className="sidebar-overlay" onClick={onClose} />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="brand-mark" style={{ width: 30, height: 30, fontSize: 12 }}>
              DS
            </span>
            <span className="sidebar-brand-name">DeepSeek</span>
          </div>
          <button type="button" className="sidebar-close" onClick={onClose} aria-label="收起侧边栏">
            <CloseOutlined />
          </button>
        </div>

        <button type="button" className="new-chat-btn" onClick={onNewChat}>
          <PlusOutlined />
          <span>开启新对话</span>
        </button>

        <div className="sidebar-section-label">历史对话</div>

        <div className="session-list">
          {loading ? (
            <div className="session-skeleton">
              <Skeleton active paragraph={{ rows: 4 }} title={false} />
            </div>
          ) : sessions.length === 0 ? (
            <div className="session-empty">暂无会话，开始你的第一次对话吧</div>
          ) : (
            sessions.map((session) => {
              const active = session.id === currentSessionId;
              const editing = session.id === editingId;
              return (
                <div
                  key={session.id}
                  className={`session-item${active ? ' active' : ''}${editing ? ' editing' : ''}`}
                  onClick={() => {
                    if (!editing) onSelect(session.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (!editing && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelect(session.id);
                    }
                  }}
                >
                  {editing ? (
                    <Input
                      size="small"
                      autoFocus
                      value={draft}
                      maxLength={50}
                      showCount={false}
                      onChange={(e) => setDraft(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onPressEnter={() => void commitRename(session)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          cancelRename();
                        }
                      }}
                      onBlur={() => {
                        if (!committingRef.current) void commitRename(session);
                      }}
                      placeholder="输入会话名称"
                    />
                  ) : (
                    <>
                      <span className="session-title" title={session.title}>
                        {session.title}
                      </span>
                      <span className="session-actions" onClick={(e) => e.stopPropagation()}>
                        <Dropdown menu={menuFor(session)} trigger={['click']} placement="bottomRight">
                          <button type="button" className="session-more" aria-label="会话操作">
                            <MoreOutlined />
                          </button>
                        </Dropdown>
                      </span>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="sidebar-footer">
          <div className="user-info">
            <Avatar size={32} className="user-avatar">
              {user?.username?.slice(0, 1).toUpperCase() || 'U'}
            </Avatar>
            <span className="user-name" title={user?.username}>
              {user?.username}
            </span>
          </div>
          <Tooltip title="退出登录">
            <button type="button" className="logout-btn" onClick={onLogout} aria-label="退出登录">
              <LogoutOutlined />
            </button>
          </Tooltip>
        </div>
      </aside>
    </>
  );
}
