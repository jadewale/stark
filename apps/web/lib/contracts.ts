import { GAME_FORMATS, type GameFormat } from '@stark/shared';

export { GAME_FORMATS, type GameFormat };

// TODO: Import TeamView and GameView from '@stark/shared' once origin/user-games (PR #4) merges.
// Matches origin/user-games:packages/shared/src/player.ts.
export interface TeamView {
  id: string;
  name: string;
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
