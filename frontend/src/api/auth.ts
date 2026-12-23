import type { ApiEnvelope } from './http';
import { http } from './http';
import type { AuthData, User } from '../types';

export async function apiRegister(username: string, password: string): Promise<AuthData> {
  const res = await http.post<ApiEnvelope<AuthData>>('/auth/register', { username, password });
  return res.data.data;
}

export async function apiLogin(username: string, password: string): Promise<AuthData> {
  const res = await http.post<ApiEnvelope<AuthData>>('/auth/login', { username, password });
  return res.data.data;
}

export async function apiMe(): Promise<User> {
  const res = await http.get<ApiEnvelope<{ user: User }>>('/auth/me');
  return res.data.data.user;
}
