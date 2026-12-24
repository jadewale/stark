'use client';

import type {
  AttributeKey,
  AttributeRating,
  PlayerProfile,
  RateAttributeRequest,
} from '@stark/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { playersApi, type ApiError, type PlayersApi } from '@/lib/api';
import { queryKeys } from './keys';

export interface UsePlayerQueryOptions {
  enabled?: boolean;
}

export function useMyProfile(options?: UsePlayerQueryOptions) {
  return useQuery<PlayerProfile, ApiError>({
    queryKey: queryKeys.players.me,
    queryFn: ({ signal }) => playersApi.getMe(signal),
    enabled: options?.enabled ?? true,
  });
}

export function usePlayerProfile(playerId: string, options?: UsePlayerQueryOptions) {
  return useQuery<PlayerProfile, ApiError>({
    queryKey: queryKeys.players.detail(playerId),
    queryFn: ({ signal }) => playersApi.getById(playerId, signal),
    enabled: Boolean(playerId) && (options?.enabled ?? true),
  });
}

export function useAttributeRatings(
  playerId: string,
  attributeKey: AttributeKey | null,
  options?: UsePlayerQueryOptions,
) {
  return useQuery<AttributeRating[], ApiError>({
    queryKey: attributeKey
      ? queryKeys.players.attributeRatings(playerId, attributeKey)
      : [...queryKeys.players.all, playerId, 'attributes', 'none'],
    queryFn: ({ signal }) => {
      if (!attributeKey) return Promise.resolve([]);
      return playersApi.getAttributeRatings(playerId, attributeKey, signal);
    },
    enabled: Boolean(playerId && attributeKey) && (options?.enabled ?? true),
  });
}

export interface RateAttributeVariables {
  attributeKey: AttributeKey;
  stars: RateAttributeRequest['stars'];
  note?: string | null;
}

export function useRateAttribute(playerId: string, api: PlayersApi = playersApi) {
  const queryClient = useQueryClient();

  return useMutation<PlayerProfile, ApiError, RateAttributeVariables>({
    mutationFn: ({ attributeKey, stars, note }) =>
      api.rateAttribute(playerId, attributeKey, {
        stars,
        ...(note !== undefined ? { note } : {}),
      }),
    onSuccess: async (updated, variables) => {
      queryClient.setQueryData(queryKeys.players.detail(playerId), updated);
      if (updated.isMe) {
        queryClient.setQueryData(queryKeys.players.me, updated);
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.players.attributeRatings(playerId, variables.attributeKey),
      });
    },
  });
}

export function useDeleteRating(playerId: string, api: PlayersApi = playersApi) {
  const queryClient = useQueryClient();

  return useMutation<PlayerProfile, ApiError, AttributeKey>({
    mutationFn: (attributeKey) => api.deleteRating(playerId, attributeKey),
    onSuccess: async (updated, attributeKey) => {
      if (updated) {
        queryClient.setQueryData(queryKeys.players.detail(playerId), updated);
        if (updated.isMe) {
          queryClient.setQueryData(queryKeys.players.me, updated);
        }
      } else {
        await queryClient.invalidateQueries({ queryKey: queryKeys.players.detail(playerId) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.players.me });
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.players.attributeRatings(playerId, attributeKey),
      });
    },
  });
}

export function useDeleteOwnNote(
  playerId: string,
  attributeKey: AttributeKey | null,
  api: PlayersApi = playersApi,
) {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string>({
    mutationFn: (ratingId) => api.deleteOwnNote(ratingId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.players.me }),
        queryClient.invalidateQueries({ queryKey: queryKeys.players.detail(playerId) }),
        attributeKey
          ? queryClient.invalidateQueries({
              queryKey: queryKeys.players.attributeRatings(playerId, attributeKey),
            })
          : Promise.resolve(),
      ]);
    },
  });
}

export interface UploadAvatarVariables {
  file: File;
  onProgress?: (percent: number) => void;
}

export function useUploadAvatar(api: PlayersApi = playersApi) {
  const queryClient = useQueryClient();

  return useMutation<PlayerProfile, Error, UploadAvatarVariables>({
    mutationFn: ({ file, onProgress }) => api.uploadAvatar(file, { onProgress }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.players.me, updated);
      queryClient.setQueryData(queryKeys.players.detail(updated.id), updated);
    },
  });
}
