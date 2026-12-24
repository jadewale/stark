import { GAME_FORMATS, type GameFormat } from '@stark/shared';

export { GAME_FORMATS, type GameFormat };

// TODO: Import JERSEY_COLORS and JerseyColor from '@stark/shared' once the fixed jersey palette lands on main.
export const JERSEY_COLORS = {
  red: { label: 'Red', hex: '#dc2626' },
  blue: { label: 'Blue', hex: '#2563eb' },
  sky: { label: 'Sky', hex: '#0ea5e9' },
  green: { label: 'Green', hex: '#16a34a' },
  yellow: { label: 'Yellow', hex: '#eab308' },
  amber: { label: 'Amber', hex: '#f59e0b' },
  orange: { label: 'Orange', hex: '#ea580c' },
  purple: { label: 'Purple', hex: '#7c3aed' },
  pink: { label: 'Pink', hex: '#db2777' },
  teal: { label: 'Teal', hex: '#0d9488' },
  navy: { label: 'Navy', hex: '#1e3a8a' },
  black: { label: 'Black', hex: '#18181b' },
  white: { label: 'White', hex: '#f8fafc' },
} as const;

export type JerseyColor = keyof typeof JERSEY_COLORS;

export const UNKNOWN_JERSEY_COLOR = { label: 'Neutral', hex: '#94a3b8' } as const;

/** Resolves a `jerseyColor` palette key to `{ label, hex }`, falling back to neutral grey. */
export function resolveJerseyColor(key: string): { label: string; hex: string } {
  if (Object.prototype.hasOwnProperty.call(JERSEY_COLORS, key)) {
    return JERSEY_COLORS[key as JerseyColor];
  }
  return UNKNOWN_JERSEY_COLOR;
}

// TODO: Import TeamView and GameView from '@stark/shared' once origin/user-games (PR #4) merges.
// Matches origin/user-games:packages/shared/src/player.ts.
export interface TeamView {
  id: string;
  name: string;
  /** Key in `JERSEY_COLORS` (e.g. 'red', 'blue', 'sky'). */
  jerseyColor: string;
  memberCount: number;
}

export interface GameView {
  id: string;
  name: string;
  format: GameFormat;
  maxSquadSize: number;
  /** ISO 8601 */
  startsAt: string;
  /** ISO 8601 */
  endsAt: string;
  teams: TeamView[];
  /** The team the current user is on in this game, or null. */
  myTeamId: string | null;
}

// TODO: Import realtime contracts from '@stark/shared' once origin/realtime merges.
// Matches origin/realtime:packages/shared/src/realtime.ts.
export const SOCKET_EVENTS = {
  joinSucceeded: 'game.join.succeeded',
  joinFailed: 'game.join.failed',
} as const;

export type JoinFailureReason = 'game_not_available' | 'team_full' | 'already_joined';

export type SocketPayloads = {
  [SOCKET_EVENTS.joinSucceeded]: { requestId: string; gameId: string; teamId: string };
  /** `message` is user-facing, e.g. "Game not available". */
  [SOCKET_EVENTS.joinFailed]: {
    requestId: string;
    gameId: string;
    teamId: string;
    reason: JoinFailureReason;
    message: string;
  };
};

/** Response of POST /api/games/:gameId/teams/:teamId/join. */
export type JoinRequestAccepted = { requestId: string; status: 'queued' };

/** Response of GET /api/realtime/token. */
export type RealtimeTokenResponse = { token: string; expiresAt?: string };
