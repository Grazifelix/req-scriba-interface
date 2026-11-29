import type { components } from './schema';

type SessionOut = components['schemas']['SessionOut'];
export type AuthUser = components['schemas']['UserOut'];

export interface Session {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

// Sessão de login guardada no navegador. Sem armazenamento local (aba privada, bloqueio), vale só enquanto a
// página estiver aberta.
const STORAGE_KEY = 'reqscriba.sessao';
export const SESSION_EXPIRED_EVENT = 'reqscriba:sessao-expirada';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

let memorySession: Session | null = null;

const isValid = (session: Session | null): session is Session =>
  !!session?.token && !!session.user && new Date(session.expiresAt).getTime() > Date.now();

export const getSession = (): Session | null => {
  let session = memorySession;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) session = JSON.parse(raw) as Session;
  } catch {
    // Armazenamento indisponível ou conteúdo corrompido: usa a sessão em memória.
  }
  return isValid(session) ? session : null;
};

export const saveSession = (session: Session | null): void => {
  memorySession = session;
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sem armazenamento local, a sessão vale apenas nesta página.
  }
};

export const getToken = (): string | null => getSession()?.token ?? null;

// Chamado pelo cliente HTTP ao receber 401: limpa a sessão e avisa o App para voltar à tela de login.
export const expireSession = (): void => {
  saveSession(null);
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
};

export const toSession = (s: SessionOut): Session => ({ token: s.token, expiresAt: s.expira_em, user: s.usuario });

export const validateEmail = (email: string): string | null => {
  if (!email) return 'Informe o e-mail.';
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) return 'Informe um e-mail válido.';
  return null;
};

export const validateNewPassword = (password: string): string | null => {
  if (password.length < PASSWORD_MIN_LENGTH) return `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  if (password.length > PASSWORD_MAX_LENGTH) return `Use no máximo ${PASSWORD_MAX_LENGTH} caracteres.`;
  return null;
};
