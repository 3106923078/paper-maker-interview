import type { ApiEnvelope } from './http';
import { http } from './http';
import type { ChatMessage, SessionItem } from '../types';

export async function apiListSessions(): Promise<SessionItem[]> {
  const res = await http.get<ApiEnvelope<{ sessions: SessionItem[] }>>('/sessions');
  return res.data.data.sessions;
}

export async function apiCreateSession(title?: string): Promise<SessionItem> {
  const res = await http.post<ApiEnvelope<{ session: SessionItem }>>('/sessions', { title });
  return res.data.data.session;
}

export async function apiRenameSession(id: number, title: string): Promise<SessionItem> {
  const res = await http.patch<ApiEnvelope<{ session: SessionItem }>>(`/sessions/${id}`, { title });
  return res.data.data.session;
}

export async function apiDeleteSession(id: number): Promise<void> {
  await http.delete<ApiEnvelope<{ deleted: boolean }>>(`/sessions/${id}`);
}

export async function apiGetMessages(sessionId: number): Promise<ChatMessage[]> {
  const res = await http.get<ApiEnvelope<{ messages: ChatMessage[] }>>(`/sessions/${sessionId}/messages`);
  return res.data.data.messages.map((m) => ({ ...m, streaming: false }));
}
