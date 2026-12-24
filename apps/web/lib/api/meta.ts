import type { JerseyColorOption } from '@stark/shared';
import { apiClient, type ApiClient } from './client';

export function createMetaApi(client: ApiClient = apiClient) {
  return {
    jerseyColors(signal?: AbortSignal): Promise<JerseyColorOption[]> {
      return client.get<JerseyColorOption[]>('/api/meta/jersey-colors', { signal });
    },
  };
}

export const metaApi = createMetaApi();
