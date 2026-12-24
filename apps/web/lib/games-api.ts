import type { GameView } from '@stark/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string): Promise<T> {
  const res = await fetch(`/api${path}`, { method });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    // Nest sends { message: string } or, for validation, { message: string[] }.
    const message = [body?.message].flat().join('. ') || 'Something went wrong. Try again.';
    throw new ApiError(res.status, message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const gamesApi = {
  list: () => request<GameView[]>('GET', '/games'),
  join: (gameId: string, teamId: string) => request<void>('POST', `/games/${gameId}/teams/${teamId}/join`),
  leave: (gameId: string) => request<void>('DELETE', `/games/${gameId}/membership`),
};
