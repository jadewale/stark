// WebSocket (socket.io) contract between the API and the web app.
//
// The browser gets a short-lived token from GET /api/realtime/token (signed-in only), then connects to
// the API's socket.io server with { auth: { token } }. Each socket joins a private room for its user,
// so the server can message one user wherever they have the app open.

export const SOCKET_EVENTS = {
  joinSucceeded: 'game.join.succeeded',
  joinFailed: 'game.join.failed',
} as const;

export type JoinFailureReason = 'game_not_available' | 'team_full' | 'already_joined';

export type SocketPayloads = {
  [SOCKET_EVENTS.joinSucceeded]: { requestId: string; gameId: string; teamId: string };
  /** `message` is user-facing, e.g. "Game not available". */
  [SOCKET_EVENTS.joinFailed]: { requestId: string; gameId: string; teamId: string; reason: JoinFailureReason; message: string };
};

/** Response of POST /api/games/:gameId/teams/:teamId/join: the request is queued, the result arrives over the socket. */
export type JoinRequestAccepted = { requestId: string; status: 'queued' };

/** Response of GET /api/realtime/token. */
export type RealtimeTokenResponse = { token: string; expiresAt: string };
