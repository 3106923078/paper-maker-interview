import { useState } from 'react';
import { App as AntdApp, Button, Form, Input, Tabs } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { apiErrorMessage } from '../api/http';
import { useAuth } from '../context/AuthContext';

type Mode = 'login' | 'register';

interface FormValues {
  username: string;
  password: string;
  confirm?: string;
}

function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <div className="brand-mark" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      DS
    </div>
  );
}

export default function AuthPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = AntdApp.useApp();
  const [mode, setMode] = useState<Mode>('login');
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm<FormValues>();

  if (user) {
    const from = (location.state as { from?: string } | null)?.from || '/';
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (values: FormValues) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(values.username.trim(), values.password);
        message.success('登录成功');
      } else {
        await register(values.username.trim(), values.password);
        message.success('注册成功，已自动登录');
      }
      const from = (location.state as { from?: string } | null)?.from || '/';
      navigate(from, { replace: true });
    } catch (err) {
      message.error(apiErrorMessage(err, mode === 'login' ? '登录失败' : '注册失败'));
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: string) => {
    setMode(next as Mode);
    form.resetFields();
  };

  return (
    <div className="auth-page">
      <div className="auth-orb auth-orb-1" />
      <div className="auth-orb auth-orb-2" />
      <div className="auth-card">
        <div className="auth-brand">
          <BrandMark size={52} />
          <div>
            <h1>DeepSeek 聊天</h1>
            <p>探索未至之境 · 智能对话助手</p>
          </div>
        </div>

        <Tabs
          activeKey={mode}
          onChange={switchMode}
          centered
          items={[
            { key: 'login', label: '登录' },
            { key: 'register', label: '注册' },
          ]}
        />

        <Form<FormValues>
          form={form}
          layout="vertical"
          size="large"
          requiredMark={false}
          onFinish={handleSubmit}
          autoComplete="off"
          className="auth-form"
        >
          <Form.Item
            label="用户名"
            name="username"
            rules={[
              { required: true, message: '请输入用户名' },
              { min: 3, max: 20, message: '用户名长度为 3-20 位' },
              {
                pattern: /^[A-Za-z0-9_\u4e00-\u9fa5]+$/,
                message: '仅支持字母、数字、下划线或中文',
              },
            ]}
          >
            <Input
              prefix={<UserOutlined />}
              placeholder="请输入用户名"
              maxLength={20}
              allowClear
              autoFocus
            />
          </Form.Item>

          <Form.Item
            label="密码"
            name="password"
            rules={[
              { required: true, message: '请输入密码' },
              ...(mode === 'register'
                ? [{ min: 6, max: 64, message: '密码长度为 6-64 位' }]
                : [{ max: 64, message: '密码长度为 1-64 位' }]),
            ]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder={mode === 'register' ? '请设置密码（至少 6 位）' : '请输入密码'}
              maxLength={64}
            />
          </Form.Item>

          {mode === 'register' && (
            <Form.Item
              label="确认密码"
              name="confirm"
              dependencies={['password']}
              rules={[
                { required: true, message: '请再次输入密码' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password') === value) return Promise.resolve();
                    return Promise.reject(new Error('两次输入的密码不一致'));
                  },
                }),
              ]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="请再次输入密码" maxLength={64} />
            </Form.Item>
          )}

          <Form.Item style={{ marginBottom: 8 }}>
            <Button type="primary" htmlType="submit" block loading={submitting} className="auth-submit">
              {mode === 'login' ? '登 录' : '注册并登录'}
            </Button>
          </Form.Item>
        </Form>

        <div className="auth-footer">
          {mode === 'login' ? (
            <span>
              还没有账号？<a onClick={() => switchMode('register')}>立即注册</a>
            </span>
          ) : (
            <span>
              已有账号？<a onClick={() => switchMode('login')}>直接登录</a>
            </span>
          )}
        </div>
      </div>
      <div className="auth-copyright">DeepSeek Chat · React + FastAPI + MySQL</div>
    </div>
  );
}
