'use client';

import {
  SOCKET_EVENTS,
  type GameView,
  type JoinRequestAccepted,
  type SocketPayloads,
} from '@stark/shared';
import { DEFAULT_JERSEY_COLOR_OPTIONS } from './contracts';
import type { RealtimeStatus, RealtimeTransport } from './use-realtime';

/**
 * Dev-only browser mock activated only when `NODE_ENV !== 'production'` and
 * `NEXT_PUBLIC_MOCK_API=1`. Lets the web app be exercised and screenshotted
 * without running the NestJS API or database.
 */
export const isMockApiEnabled =
  process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_MOCK_API === '1';

type ListenerMap = {
  [E in keyof SocketPayloads]: Set<(payload: SocketPayloads[E]) => void>;
};

const listeners: ListenerMap = {
  [SOCKET_EVENTS.joinSucceeded]: new Set(),
  [SOCKET_EVENTS.joinFailed]: new Set(),
};

function emitMockEvent<E extends keyof SocketPayloads>(event: E, payload: SocketPayloads[E]) {
  for (const handler of listeners[event]) {
    handler(payload);
  }
}

export function createMockRealtimeTransport(): RealtimeTransport {
  const statusListeners = new Set<(status: RealtimeStatus) => void>();
  let connected = false;

  return {
    connect() {
      connected = true;
      for (const handler of statusListeners) handler('connected');
    },
    disconnect() {
      connected = false;
      for (const handler of statusListeners) handler('disconnected');
    },
    on(event, handler) {
      listeners[event].add(handler);
      return () => {
        listeners[event].delete(handler);
      };
    },
    onStatusChange(handler) {
      statusListeners.add(handler);
      handler(connected ? 'connected' : 'disconnected');
      return () => {
        statusListeners.delete(handler);
      };
    },
  };
}

const MOCK_USER = {
  id: 'mock-user-1',
  name: 'Alex Morgan',
  email: 'alex@example.com',
  image: null as string | null,
  emailVerified: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function createInitialGames(): GameView[] {
  const now = new Date();
  const slot = (daysAhead: number, hour: number, durationHours: number) => {
    const start = new Date(now);
    start.setDate(start.getDate() + daysAhead);
    start.setHours(hour, 0, 0, 0);
    const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
    return { startsAt: start.toISOString(), endsAt: end.toISOString() };
  };

  return [
    {
      id: 'game-floodlight-5s',
      name: 'Floodlight 5s',
      format: 'five_a_side',
      maxSquadSize: 5,
      ...slot(1, 19, 1),
      teams: [
        { id: 'team-emerald', name: 'Emerald XI', jerseyColor: 'green', memberCount: 3, members: [] },
        { id: 'team-cobalt', name: 'Cobalt FC', jerseyColor: 'blue', memberCount: 4, members: [] },
      ],
      myTeamId: null,
    },
    {
      id: 'game-evening-clash',
      name: 'Evening Pitch Clash',
      format: 'five_a_side',
      maxSquadSize: 5,
      ...slot(2, 20, 1),
      teams: [
        { id: 'team-gold', name: 'Gold Rovers', jerseyColor: 'yellow', memberCount: 5, members: [] },
        { id: 'team-crimson', name: 'Crimson Athletic', jerseyColor: 'red', memberCount: 4, members: [] },
      ],
      myTeamId: 'team-crimson',
    },
    {
      id: 'game-weekend-11s',
      name: 'Pitch Classic 11s',
      format: 'eleven_a_side',
      maxSquadSize: 11,
      ...slot(4, 10, 2),
      teams: [
        { id: 'team-ivory', name: 'Northside Ivory', jerseyColor: 'white', memberCount: 9, members: [] },
        { id: 'team-obsidian', name: 'Harbour Black', jerseyColor: 'black', memberCount: 8, members: [] },
      ],
      myTeamId: null,
    },
  ];
}

let mockInstalled = false;
let mockSignedIn = true;
let mockGames: GameView[] = createInitialGames();
let requestCounter = 0;

function readMockParams() {
  if (typeof window === 'undefined') return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function installDevMockFetch(): void {
  if (!isMockApiEnabled || typeof window === 'undefined' || mockInstalled) return;
  mockInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(rawUrl, window.location.origin);
    const path = url.pathname;
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const params = readMockParams();

    // Respect query override for signed-out flows (e.g. ?mockAuth=signed-out).
    const authParam = params.get('mockAuth');
    const signedIn = authParam === 'signed-out' ? false : authParam === 'signed-in' ? true : mockSignedIn;

    if (path === '/api/auth/get-session') {
      if (!signedIn) return jsonResponse(null, 200);
      return jsonResponse({
        session: {
          id: 'mock-session-1',
          userId: MOCK_USER.id,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          token: 'mock-token',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: MOCK_USER,
      });
    }

    if (path === '/api/auth/sign-out' && method === 'POST') {
      mockSignedIn = false;
      return jsonResponse({ success: true }, 200);
    }

    if (path === '/api/auth/sign-in/magic-link' && method === 'POST') {
      await new Promise((r) => setTimeout(r, 350));
      return jsonResponse({ status: true }, 200);
    }

    if (path === '/api/auth/sign-in/social' && method === 'POST') {
      mockSignedIn = true;
      await new Promise((r) => setTimeout(r, 250));
      return jsonResponse({ url: '/games', redirect: true }, 200);
    }

    if (path === '/api/meta/jersey-colors' && method === 'GET') {
      return jsonResponse(DEFAULT_JERSEY_COLOR_OPTIONS, 200);
    }

    if (path === '/api/realtime/token' && method === 'GET') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      return jsonResponse({
        token: 'mock-realtime-token',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      });
    }

    if (path === '/api/games' && method === 'GET') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const state = params.get('mockState');
      if (state === 'loading') {
        await new Promise((r) => setTimeout(r, 60_000));
        return jsonResponse([], 200);
      }
      if (state === 'error') {
        return jsonResponse({ message: 'Could not reach the games service right now.' }, 500);
      }
      if (state === 'empty') {
        return jsonResponse([], 200);
      }
      return jsonResponse(structuredClone(mockGames), 200);
    }

    const joinMatch = path.match(/^\/api\/games\/([^/]+)\/teams\/([^/]+)\/join$/);
    if (joinMatch && method === 'POST') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const gameId = decodeURIComponent(joinMatch[1]);
      const teamId = decodeURIComponent(joinMatch[2]);
      const requestId = `mock-req-${++requestCounter}`;
      const joinMode = params.get('mockJoin');
      const delayMs = Number(params.get('mockDelay') ?? '900');

      const accepted: JoinRequestAccepted = { requestId, status: 'queued' };

      if (joinMode !== 'timeout') {
        window.setTimeout(() => {
          const game = mockGames.find((g) => g.id === gameId);
          const team = game?.teams.find((t) => t.id === teamId);

          if (joinMode === 'fail' || !game || !team) {
            emitMockEvent(SOCKET_EVENTS.joinFailed, {
              requestId,
              gameId,
              teamId,
              reason: 'game_not_available',
              message: 'Game not available',
            });
            return;
          }

          if (game.myTeamId) {
            emitMockEvent(SOCKET_EVENTS.joinFailed, {
              requestId,
              gameId,
              teamId,
              reason: 'already_joined',
              message: 'You are already on a team in this game',
            });
            return;
          }

          if (team.memberCount >= game.maxSquadSize) {
            emitMockEvent(SOCKET_EVENTS.joinFailed, {
              requestId,
              gameId,
              teamId,
              reason: 'team_full',
              message: 'Team is full',
            });
            return;
          }

          team.memberCount += 1;
          game.myTeamId = team.id;

          emitMockEvent(SOCKET_EVENTS.joinSucceeded, {
            requestId,
            gameId,
            teamId,
          });
        }, Number.isFinite(delayMs) ? delayMs : 900);
      }

      return jsonResponse(accepted, 202);
    }

    const leaveMatch = path.match(/^\/api\/games\/([^/]+)\/membership$/);
    if (leaveMatch && method === 'DELETE') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const gameId = decodeURIComponent(leaveMatch[1]);
      const game = mockGames.find((g) => g.id === gameId);
      if (game && game.myTeamId) {
        const team = game.teams.find((t) => t.id === game.myTeamId);
        if (team && team.memberCount > 0) team.memberCount -= 1;
        game.myTeamId = null;
      }
      return new Response(null, { status: 204 });
    }

    return originalFetch(input, init);
  };
}
