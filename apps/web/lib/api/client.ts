import { ApiError, extractApiErrorMessage } from './error';

export interface ApiRequestOptions {
  signal?: AbortSignal;
  headers?: HeadersInit;
}

/**
 * Typed HTTP client interface for calling the Stark API.
 * Components never call `fetch` directly; they go through query hooks backed by an `ApiClient`.
 */
export interface ApiClient {
  get<T>(path: string, options?: ApiRequestOptions): Promise<T>;
  post<T, B = unknown>(path: string, body?: B, options?: ApiRequestOptions): Promise<T>;
  put<T, B = unknown>(path: string, body?: B, options?: ApiRequestOptions): Promise<T>;
  patch<T, B = unknown>(path: string, body?: B, options?: ApiRequestOptions): Promise<T>;
  delete<T = void>(path: string, options?: ApiRequestOptions): Promise<T>;
}

function resolveApiPath(path: string): string {
  if (/^https?:\/\//i.test(path) || path.startsWith('//')) {
    throw new Error(`ApiClient only allows same-origin /api paths; received "${path}"`);
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return normalized.startsWith('/api/') || normalized === '/api' ? normalized : `/api${normalized}`;
}

async function parseResponseBody(res: Response): Promise<unknown> {
  if (res.status === 204 || res.status === 205) return undefined;
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export class FetchApiClient implements ApiClient {
  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    options?: ApiRequestOptions,
  ): Promise<T> {
    const headers = new Headers(options?.headers);
    headers.set('Accept', 'application/json');
    if (body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(resolveApiPath(path), {
      method,
      credentials: 'include',
      cache: method === 'GET' ? 'no-store' : undefined,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: options?.signal,
    });

    const parsed = await parseResponseBody(res);

    if (!res.ok) {
      const fallback = res.statusText || `Request failed (${res.status})`;
      throw new ApiError({
        status: res.status,
        message: extractApiErrorMessage(parsed, fallback),
        body: parsed,
      });
    }

    return parsed as T;
  }

  get<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>('GET', path, undefined, options);
  }

  post<T, B = unknown>(path: string, body?: B, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>('POST', path, body, options);
  }

  put<T, B = unknown>(path: string, body?: B, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>('PUT', path, body, options);
  }

  patch<T, B = unknown>(path: string, body?: B, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>('PATCH', path, body, options);
  }

  delete<T = void>(path: string, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>('DELETE', path, undefined, options);
  }
}

export const apiClient: ApiClient = new FetchApiClient();
