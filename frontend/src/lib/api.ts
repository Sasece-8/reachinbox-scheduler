import type { Email, EmailListKind, Paginated, ScheduleRequest, ScheduleResponse } from '../types/email';
import type { User } from '../types/user';

const BASE: string = import.meta.env.VITE_API_URL ?? '/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      credentials: 'include', // send the session cookie
      headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Is the API running?');
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const body = (data ?? {}) as { error?: string; message?: string };
    throw new ApiError(response.status, body.error ?? 'UNKNOWN', body.message ?? 'Request failed');
  }
  return data as T;
}

export const googleLoginUrl = `${BASE}/auth/google`;

export const api = {
  async getMe(): Promise<User | null> {
    try {
      return (await request<{ user: User }>('/auth/me')).user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null; // simply "not logged in"
      throw err;
    }
  },
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  schedule: (payload: ScheduleRequest) =>
    request<ScheduleResponse>('/emails/schedule', { method: 'POST', body: JSON.stringify(payload) }),
  listEmails: (kind: EmailListKind, page: number, limit: number, q = '') => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (q) params.set('q', q);
    return request<Paginated<Email>>(`/emails/${kind}?${params.toString()}`);
  },
};