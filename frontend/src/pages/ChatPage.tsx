import { Button } from 'antd';
import { LogoutOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';

/** 占位页：完整聊天界面在 feature/frontend-chat 中实现。 */
export default function ChatPage() {
  const { user, logout } = useAuth();
  return (
    <div className="splash-screen">
      <h2>欢迎，{user?.username}</h2>
      <p>聊天界面开发中…</p>
      <Button icon={<LogoutOutlined />} onClick={logout}>
        退出登录
      </Button>
    </div>
  );
}
