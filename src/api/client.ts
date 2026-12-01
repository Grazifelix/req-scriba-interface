import { expireSession, getToken } from './auth.ts';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
const API_PREFIX = '/api/v1';

type ErrorDetail = { campo?: string };

export class ApiError extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly detalhes: unknown;

  constructor(status: number, codigo: string, mensagem: string, detalhes: unknown = null) {
    super(mensagem);
    this.name = 'ApiError';
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}

const NETWORK_ERROR_MESSAGE =
  `Não foi possível conectar à API em ${API_URL}. ` +
  'Verifique se ela está rodando e se esta origem está liberada em REQSCRIBA_CORS_ORIGINS.';

const toApiError = async (response: Response): Promise<ApiError> => {
  const fallback = `A API respondeu com erro ${response.status}.`;
  try {
    const { erro } = await response.json();
    let message: string = erro?.mensagem || fallback;
    if (erro?.codigo === 'entrada_invalida' && Array.isArray(erro.detalhes)) {
      const fields = (erro.detalhes as ErrorDetail[]).map((d) => d.campo).filter(Boolean);
      if (fields.length > 0) message += ` Campos: ${fields.join(', ')}.`;
    }
    return new ApiError(response.status, erro?.codigo || `http_${response.status}`, message, erro?.detalhes);
  } catch {
    return new ApiError(response.status, `http_${response.status}`, fallback);
  }
};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
}

// Sem timeout próprio: a avaliação QUS e a geração de perguntas rodam o LLM dentro da requisição.
export const apiRequest = async <T>(path: string, { method = 'GET', body, form }: RequestOptions = {}): Promise<T> => {
  const headers: Record<string, string> = {};
  headers['ngrok-skip-browser-warning'] = 'true'; // adicionar aceite do header do ngrok
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${API_PREFIX}${path}`, {
      method,
      headers,
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    throw new ApiError(0, 'sem_conexao', NETWORK_ERROR_MESSAGE);
  }

  // 401 com token enviado: sessão expirada ou encerrada. Sem token (login com senha errada), só mostra o erro.
  if (response.status === 401 && token) expireSession();
  if (!response.ok) throw await toApiError(response);
  return (response.status === 204 ? undefined : await response.json()) as T;
};

// As URLs retornadas pela API são relativas à raiz dela. O `<audio src>` não envia cabeçalhos, então o token vai
// na query (a API só o aceita na rota do arquivo de áudio). Ao entrar ou sair, o cache das consultas é limpo e as
// URLs são geradas de novo com o token atual.
export const apiFileUrl = (relativeUrl: string): string => {
  const url = new URL(relativeUrl, API_URL);
  const token = getToken();
  if (token) url.searchParams.set('token', token);
  return url.href;
};

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'Ocorreu um erro inesperado.';
