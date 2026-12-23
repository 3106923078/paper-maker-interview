import axios from 'axios';

export const TOKEN_KEY = 'ds_token';
export const USER_KEY = 'ds_user';

export const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');

export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

export const http = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = String(error?.config?.url || '');
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/register');
    if (status === 401 && !isAuthCall) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.dispatchEvent(new Event('ds:unauthorized'));
    }
    return Promise.reject(error);
  },
);

export function apiErrorMessage(error: unknown, fallback = '请求失败，请稍后重试'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
    if (error.code === 'ECONNABORTED') return '请求超时，请稍后重试';
    if (!error.response) return '无法连接服务器，请确认后端服务已启动';
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
