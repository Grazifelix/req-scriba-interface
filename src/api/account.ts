import { apiRequest } from './client.ts';
import { Session, toSession } from './auth.ts';
import type { components } from './schema';

type SessionOut = components['schemas']['SessionOut'];

export const login = async (email: string, senha: string): Promise<Session> =>
  toSession(await apiRequest<SessionOut>('/auth/login', { method: 'POST', body: { email, senha } }));

export const register = async (nome: string, email: string, senha: string): Promise<Session> =>
  toSession(await apiRequest<SessionOut>('/auth/cadastro', { method: 'POST', body: { nome, email, senha } }));

export const logout = (): Promise<void> => apiRequest<void>('/auth/logout', { method: 'POST' });
