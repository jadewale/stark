'use client';

import type { JerseyColorOption } from '@stark/shared';
import { useQuery } from '@tanstack/react-query';
import { metaApi, type ApiError } from '@/lib/api';
import { DEFAULT_JERSEY_COLOR_OPTIONS } from '@/lib/contracts';
import { queryKeys } from './keys';

export interface UseJerseyColorsOptions {
  enabled?: boolean;
}

export function useJerseyColors(options?: UseJerseyColorsOptions) {
  return useQuery<JerseyColorOption[], ApiError>({
    queryKey: queryKeys.jerseyColors,
    queryFn: ({ signal }) => metaApi.jerseyColors(signal),
    staleTime: Number.POSITIVE_INFINITY,
    placeholderData: () => [...DEFAULT_JERSEY_COLOR_OPTIONS],
    enabled: options?.enabled ?? true,
  });
}
