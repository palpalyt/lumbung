// The one place the web app talks to the API. The access token lives only in this module's
// memory (never localStorage, where any injected script could read it). On a 401 we call
// /auth/refresh once (the httpOnly cookie proves who we are) and retry; if that fails too,
// the user is logged out.
import type { Session } from './types';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

let accessToken: string | null = null;
let refreshInFlight: Promise<Session | null> | null = null;
let onSessionExpired: () => void = () => {};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

/**
 * Asks for a new access token using the refresh cookie. Concurrent callers share one request:
 * the server rotates the refresh token, so two parallel refreshes would invalidate each other.
 */
export function refreshSession(): Promise<Session | null> {
  refreshInFlight ??= fetch(`${BASE_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) return null;
      const session = (await res.json()) as Session;
      accessToken = session.accessToken;
      return session;
    })
    .catch(() => null)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
}

function buildUrl(path: string, query?: Record<string, QueryValue>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const search = params.toString();
  return `${BASE_URL}${path}${search ? `?${search}` : ''}`;
}

function send(path: string, { method = 'GET', body, query }: RequestOptions) {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  return fetch(buildUrl(path, query), {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
}

async function sendWithRefresh(path: string, options: RequestOptions): Promise<Response> {
  let res = await send(path, options);
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const session = await refreshSession();
    if (!session) {
      onSessionExpired();
      throw new ApiError(401, 'Your session has expired. Please log in again.');
    }
    res = await send(path, options);
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { message?: string | string[] };
    const message = Array.isArray(data.message) ? data.message[0] : data.message;
    throw new ApiError(res.status, message ?? 'Something went wrong. Please try again.');
  }
  return res;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await sendWithRefresh(path, options);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** For files behind the login (PO attachments, CSV): a plain link can't send the token header. */
export async function apiBlob(path: string, query?: Record<string, QueryValue>): Promise<Blob> {
  const res = await sendWithRefresh(path, { query });
  return res.blob();
}

/** Product images are public files, served straight from the API. */
export function productImageUrl(filename: string) {
  return `${BASE_URL}/files/products/${filename}`;
}
