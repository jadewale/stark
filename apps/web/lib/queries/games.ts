'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { gamesApi, type ApiError, type JoinTeamResult } from '@/lib/api';
import type { GameView } from '@/lib/contracts';
import { queryKeys } from './keys';

export interface UseGamesOptions {
  enabled?: boolean;
}

export function useGames(options?: UseGamesOptions) {
  return useQuery<GameView[], ApiError>({
    queryKey: queryKeys.games,
    queryFn: ({ signal }) => gamesApi.list(signal),
    enabled: options?.enabled ?? true,
  });
}

export interface JoinTeamVariables {
  gameId: string;
  teamId: string;
}

export function useJoinTeam() {
  return useMutation<JoinTeamResult, ApiError, JoinTeamVariables>({
    mutationFn: ({ gameId, teamId }) => gamesApi.joinTeam(gameId, teamId),
  });
}

export function useLeaveGame() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string>({
    mutationFn: (gameId) => gamesApi.leave(gameId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.games });
    },
  });
}
