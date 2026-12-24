export interface ApiErrorInit {
  status: number;
  message: string;
  body: unknown;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly body: unknown;

  constructor({ status, message, body }: ApiErrorInit) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function extractApiErrorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'string' && body.trim().length > 0) {
    return body.trim();
  }
  if (body && typeof body === 'object') {
    const record = body as { message?: unknown; error?: unknown };
    if (Array.isArray(record.message)) {
      const messages = record.message.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      if (messages.length > 0) return messages.join(', ');
    }
    if (typeof record.message === 'string' && record.message.trim().length > 0) {
      return record.message.trim();
    }
    if (typeof record.error === 'string' && record.error.trim().length > 0) {
      return record.error.trim();
    }
  }
  return fallback;
}
