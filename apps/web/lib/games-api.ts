import type { GameView, JoinRequestAccepted } from './contracts';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string | string[]; error?: string };
    if (Array.isArray(data.message) && data.message.length > 0) {
      return data.message.join(', ');
    }
    if (typeof data.message === 'string' && data.message.trim().length > 0) {
      return data.message;
    }
    if (typeof data.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Response body is not JSON; fall back to default message.
  }
  return fallback;
}

export async function fetchGames(signal?: AbortSignal): Promise<GameView[]> {
  const res = await fetch('/api/games', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!res.ok) {
    const message = await readErrorMessage(res, 'Could not load upcoming games.');
    throw new ApiError(message, res.status);
  }

  return (await res.json()) as GameView[];
}

export type JoinTeamResponse = JoinRequestAccepted | { status: 'joined' };

export async function requestJoinTeam(gameId: string, teamId: string): Promise<JoinTeamResponse> {
  const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/teams/${encodeURIComponent(teamId)}/join`, {
    method: 'POST',
    credentials: 'include',
  });

  if (res.status === 202) {
    return (await res.json()) as JoinRequestAccepted;
  }

  // Fallback for synchronous 204 responses if tested against an API without the async queue.
  if (res.status === 204) {
    return { status: 'joined' };
  }

  const message = await readErrorMessage(res, 'Could not join that team.');
  throw new ApiError(message, res.status);
}

export async function leaveGame(gameId: string): Promise<void> {
  const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/membership`, {
    method: 'DELETE',
    credentials: 'include',
  });

  if (!res.ok) {
    const message = await readErrorMessage(res, 'Could not leave this game.');
    throw new ApiError(message, res.status);
  }
}
