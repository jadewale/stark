import type { GameView, JoinRequestAccepted, RealtimeTokenResponse } from '@/lib/contracts';
import { apiClient, type ApiClient } from './client';

export type JoinTeamResult = JoinRequestAccepted | undefined;

export function createGamesApi(client: ApiClient = apiClient) {
  return {
    list(signal?: AbortSignal): Promise<GameView[]> {
      return client.get<GameView[]>('/api/games', { signal });
    },

    joinTeam(gameId: string, teamId: string): Promise<JoinTeamResult> {
      return client.post<JoinTeamResult>(
        `/api/games/${encodeURIComponent(gameId)}/teams/${encodeURIComponent(teamId)}/join`,
      );
    },

    leave(gameId: string): Promise<void> {
      return client.delete<void>(`/api/games/${encodeURIComponent(gameId)}/membership`);
    },

    getRealtimeToken(signal?: AbortSignal): Promise<RealtimeTokenResponse> {
      return client.get<RealtimeTokenResponse>('/api/realtime/token', { signal });
    },
  };
}

export const gamesApi = createGamesApi();
