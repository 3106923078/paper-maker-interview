import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { apiLogin, apiMe, apiRegister } from '../api/auth';
import { TOKEN_KEY, USER_KEY } from '../api/http';
import type { AuthData, User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  initializing: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [initializing, setInitializing] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  const applyAuth = useCallback((data: AuthData) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const data = await apiLogin(username, password);
      applyAuth(data);
    },
    [applyAuth],
  );

  const register = useCallback(
    async (username: string, password: string) => {
      const data = await apiRegister(username, password);
      applyAuth(data);
    },
    [applyAuth],
  );

  // 启动时校验本地 token 是否仍然有效
  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (!storedToken) {
      setInitializing(false);
      return;
    }
    let cancelled = false;
    apiMe()
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setToken(storedToken);
        localStorage.setItem(USER_KEY, JSON.stringify(me));
      })
      .catch(() => {
        if (cancelled) return;
        logout();
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [logout]);

  // axios 拦截到 401 时同步退出登录态
  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('ds:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ds:unauthorized', onUnauthorized);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, token, initializing, login, register, logout }),
    [user, token, initializing, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
