import type { AttributeKey } from '@stark/shared';

export const queryKeys = {
  games: ['games'] as const,
  jerseyColors: ['meta', 'jersey-colors'] as const,
  players: {
    all: ['players'] as const,
    me: ['players', 'me'] as const,
    detail: (playerId: string) => ['players', playerId] as const,
    attributeRatings: (playerId: string, attributeKey: AttributeKey) =>
      ['players', playerId, 'attributes', attributeKey, 'ratings'] as const,
  },
} as const;
