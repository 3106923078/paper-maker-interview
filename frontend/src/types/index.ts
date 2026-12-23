export interface User {
  id: number;
  username: string;
}

export interface AuthData {
  token: string;
  user: User;
}

export type ModelId = 'deepseek-v4-flash' | 'deepseek-v4-pro';

export interface SessionItem {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface SearchReference {
  title: string;
  url: string;
  snippet: string;
  site: string;
}

export interface ChatMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string | null;
  searchResults?: SearchReference[] | null;
  model?: string | null;
  interrupted?: boolean;
  error?: boolean;
  createdAt?: string;
  /** 仅前端使用：是否正在流式生成 */
  streaming?: boolean;
  /** 仅前端使用：错误提示文案 */
  errorMessage?: string;
}
