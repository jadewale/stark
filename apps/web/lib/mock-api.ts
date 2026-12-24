'use client';

import {
  ATTRIBUTE_CATEGORIES,
  isAttributeKey,
  SOCKET_EVENTS,
  type AttributeKey,
  type AttributeRating,
  type AvatarUploadSignature,
  type GameView,
  type JoinRequestAccepted,
  type PlayerProfile,
  type SocketPayloads,
  type StarRating as StarValue,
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

interface MockPlayerRecord {
  id: string;
  name: string;
  image: string | null;
}

const mockPlayers: Record<string, MockPlayerRecord> = {
  'mock-user-1': { id: 'mock-user-1', name: 'Alex Morgan', image: null },
  'mock-user-2': { id: 'mock-user-2', name: 'Marcus Cole', image: null },
  'mock-user-3': { id: 'mock-user-3', name: 'Sofia Silva', image: null },
  'mock-user-4': { id: 'mock-user-4', name: 'Devon Brooks', image: null },
  'mock-user-5': { id: 'mock-user-5', name: 'Priya Shah', image: null },
  'mock-user-6': { id: 'mock-user-6', name: 'Jonah Reed', image: null },
};

interface MockStoredRating {
  id: string;
  playerId: string;
  attributeKey: AttributeKey;
  raterId: string;
  stars: StarValue;
  note: string | null;
  updatedAt: string;
}

let mockRatingCounter = 10;
const mockRatings: MockStoredRating[] = [
  {
    id: 'rating-1',
    playerId: 'mock-user-1',
    attributeKey: 'pace.acceleration',
    raterId: 'mock-user-2',
    stars: 5,
    note: 'Explosive first five yards on the counter last Thursday.',
    updatedAt: new Date(Date.now() - 86_400_000 * 2).toISOString(),
  },
  {
    id: 'rating-2',
    playerId: 'mock-user-1',
    attributeKey: 'pace.acceleration',
    raterId: 'mock-user-1',
    stars: 4,
    note: 'Feeling sharp after sprint drills.',
    updatedAt: new Date(Date.now() - 86_400_000).toISOString(),
  },
  {
    id: 'rating-3',
    playerId: 'mock-user-1',
    attributeKey: 'shooting.finishing',
    raterId: 'mock-user-3',
    stars: 4,
    note: 'Clinical near-post finish in the final minute.',
    updatedAt: new Date(Date.now() - 86_400_000 * 3).toISOString(),
  },
  {
    id: 'rating-4',
    playerId: 'mock-user-2',
    attributeKey: 'passing.through_balls_vision',
    raterId: 'mock-user-1',
    stars: 5,
    note: 'Threaded two line-breaking balls from deep midfield.',
    updatedAt: new Date(Date.now() - 86_400_000).toISOString(),
  },
  {
    id: 'rating-5',
    playerId: 'mock-user-2',
    attributeKey: 'defending.tackling',
    raterId: 'mock-user-3',
    stars: 4,
    note: 'Clean sliding recovery on the edge of the box.',
    updatedAt: new Date(Date.now() - 86_400_000 * 4).toISOString(),
  },
];

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));
}

function buildMockProfile(playerId: string, viewerId: string): PlayerProfile | null {
  const player = mockPlayers[playerId];
  if (!player) return null;

  const ratedAttributeAverages: number[] = [];

  const categories = ATTRIBUTE_CATEGORIES.map((cat) => {
    const catAverages: number[] = [];
    const attributes = cat.attributes.map((attr) => {
      const entries = mockRatings.filter(
        (r) => r.playerId === playerId && r.attributeKey === attr.key,
      );
      const average = avg(entries.map((e) => e.stars));
      if (average !== null) {
        catAverages.push(average);
        ratedAttributeAverages.push(average);
      }
      const mine = entries.find((e) => e.raterId === viewerId) ?? null;
      return {
        key: attr.key,
        label: attr.label,
        average,
        count: entries.length,
        myRating: mine ? { id: mine.id, stars: mine.stars, note: mine.note } : null,
      };
    });

    return {
      key: cat.key,
      label: cat.label,
      average: avg(catAverages),
      attributes,
    };
  });

  return {
    id: player.id,
    name: player.name,
    image: player.image,
    overall: avg(ratedAttributeAverages),
    isMe: player.id === viewerId,
    categories,
  };
}

function buildMockAttributeRatings(playerId: string, key: AttributeKey): AttributeRating[] {
  return mockRatings
    .filter((r) => r.playerId === playerId && r.attributeKey === key)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((r) => {
      const rater = mockPlayers[r.raterId] ?? { id: r.raterId, name: 'Player', image: null };
      return {
        id: r.id,
        raterId: r.raterId,
        raterName: rater.name,
        raterImage: rater.image,
        stars: r.stars,
        note: r.note,
        updatedAt: r.updatedAt,
      };
    });
}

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
        {
          id: 'team-emerald',
          name: 'Emerald XI',
          jerseyColor: 'green',
          memberCount: 3,
          members: [
            { id: 'mock-user-2', name: 'Marcus Cole', image: null },
            { id: 'mock-user-3', name: 'Sofia Silva', image: null },
            { id: 'mock-user-4', name: 'Devon Brooks', image: null },
          ],
        },
        {
          id: 'team-cobalt',
          name: 'Cobalt FC',
          jerseyColor: 'blue',
          memberCount: 4,
          members: [
            { id: 'mock-user-3', name: 'Sofia Silva', image: null },
            { id: 'mock-user-4', name: 'Devon Brooks', image: null },
            { id: 'mock-user-5', name: 'Priya Shah', image: null },
            { id: 'mock-user-6', name: 'Jonah Reed', image: null },
          ],
        },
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
        {
          id: 'team-gold',
          name: 'Gold Rovers',
          jerseyColor: 'yellow',
          memberCount: 5,
          members: [
            { id: 'mock-user-2', name: 'Marcus Cole', image: null },
            { id: 'mock-user-3', name: 'Sofia Silva', image: null },
            { id: 'mock-user-4', name: 'Devon Brooks', image: null },
            { id: 'mock-user-5', name: 'Priya Shah', image: null },
            { id: 'mock-user-6', name: 'Jonah Reed', image: null },
          ],
        },
        {
          id: 'team-crimson',
          name: 'Crimson Athletic',
          jerseyColor: 'red',
          memberCount: 4,
          members: [
            { id: 'mock-user-1', name: 'Alex Morgan', image: null },
            { id: 'mock-user-4', name: 'Devon Brooks', image: null },
            { id: 'mock-user-5', name: 'Priya Shah', image: null },
            { id: 'mock-user-6', name: 'Jonah Reed', image: null },
          ],
        },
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
        {
          id: 'team-ivory',
          name: 'Northside Ivory',
          jerseyColor: 'white',
          memberCount: 9,
          members: [
            { id: 'mock-user-2', name: 'Marcus Cole', image: null },
            { id: 'mock-user-3', name: 'Sofia Silva', image: null },
            { id: 'mock-user-4', name: 'Devon Brooks', image: null },
            { id: 'mock-user-5', name: 'Priya Shah', image: null },
          ],
        },
        {
          id: 'team-obsidian',
          name: 'Harbour Black',
          jerseyColor: 'black',
          memberCount: 8,
          members: [
            { id: 'mock-user-1', name: 'Alex Morgan', image: null },
            { id: 'mock-user-6', name: 'Jonah Reed', image: null },
          ],
        },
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

async function readJsonBody(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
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
        user: {
          ...MOCK_USER,
          image: mockPlayers[MOCK_USER.id]?.image ?? null,
        },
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

    // Player profile endpoints
    if (path === '/api/players/me' && method === 'GET') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const profile = buildMockProfile(MOCK_USER.id, MOCK_USER.id);
      return jsonResponse(profile, 200);
    }

    if (path === '/api/players/me/avatar/signature' && method === 'POST') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const signature: AvatarUploadSignature = {
        uploadUrl: 'https://api.cloudinary.com/v1_1/mock-cloud/image/upload',
        maxFileBytes: 5 * 1024 * 1024,
        allowedFormats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
        fields: {
          api_key: 'mock-api-key',
          timestamp: String(Math.floor(Date.now() / 1000)),
          signature: 'mock-signature',
          folder: 'stark/avatars',
          public_id: MOCK_USER.id,
          overwrite: 'true',
          allowed_formats: 'jpg,jpeg,png,webp,gif',
        },
      };
      return jsonResponse(signature, 200);
    }

    if (path === '/api/players/me/avatar' && method === 'PUT') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const body = await readJsonBody(init);
      if (typeof body.url === 'string') {
        mockPlayers[MOCK_USER.id].image = body.url;
        MOCK_USER.image = body.url;
      }
      return jsonResponse(buildMockProfile(MOCK_USER.id, MOCK_USER.id), 200);
    }

    const deleteNoteMatch = path.match(/^\/api\/players\/me\/notes\/([^/]+)$/);
    if (deleteNoteMatch && method === 'DELETE') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const ratingId = decodeURIComponent(deleteNoteMatch[1]);
      const found = mockRatings.find((r) => r.id === ratingId && r.playerId === MOCK_USER.id);
      if (found) found.note = null;
      return new Response(null, { status: 204 });
    }

    const attrRatingsMatch = path.match(/^\/api\/players\/([^/]+)\/attributes\/([^/]+)\/ratings$/);
    if (attrRatingsMatch && method === 'GET') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const playerId = decodeURIComponent(attrRatingsMatch[1]);
      const attrKey = decodeURIComponent(attrRatingsMatch[2]);
      if (!mockPlayers[playerId]) return jsonResponse({ message: 'Player not found' }, 404);
      if (!isAttributeKey(attrKey)) return jsonResponse({ message: 'Invalid attribute' }, 400);
      return jsonResponse(buildMockAttributeRatings(playerId, attrKey), 200);
    }

    const rateMatch = path.match(/^\/api\/players\/([^/]+)\/ratings\/([^/]+)$/);
    if (rateMatch && (method === 'PUT' || method === 'DELETE')) {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const playerId = decodeURIComponent(rateMatch[1]);
      const attrKey = decodeURIComponent(rateMatch[2]);
      if (!mockPlayers[playerId]) return jsonResponse({ message: 'Player not found' }, 404);
      if (!isAttributeKey(attrKey)) return jsonResponse({ message: 'Invalid attribute' }, 400);

      const existingIdx = mockRatings.findIndex(
        (r) => r.playerId === playerId && r.attributeKey === attrKey && r.raterId === MOCK_USER.id,
      );

      if (method === 'DELETE') {
        if (existingIdx !== -1) mockRatings.splice(existingIdx, 1);
        return jsonResponse(buildMockProfile(playerId, MOCK_USER.id), 200);
      }

      const body = await readJsonBody(init);
      const stars = Number(body.stars) as StarValue;
      const note =
        typeof body.note === 'string' && body.note.trim().length > 0 ? body.note.trim() : null;

      if (existingIdx !== -1) {
        mockRatings[existingIdx] = {
          ...mockRatings[existingIdx],
          stars,
          note,
          updatedAt: new Date().toISOString(),
        };
      } else {
        mockRatings.push({
          id: `rating-${++mockRatingCounter}`,
          playerId,
          attributeKey: attrKey,
          raterId: MOCK_USER.id,
          stars,
          note,
          updatedAt: new Date().toISOString(),
        });
      }

      return jsonResponse(buildMockProfile(playerId, MOCK_USER.id), 200);
    }

    const playerByIdMatch = path.match(/^\/api\/players\/([^/]+)$/);
    if (playerByIdMatch && method === 'GET') {
      if (!signedIn) return jsonResponse({ message: 'Unauthorized' }, 401);
      const playerId = decodeURIComponent(playerByIdMatch[1]);
      const profile = buildMockProfile(playerId, MOCK_USER.id);
      if (!profile) return jsonResponse({ message: 'Player not found' }, 404);
      return jsonResponse(profile, 200);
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
          if (!team.members.some((member) => member.id === MOCK_USER.id)) {
            team.members.push({
              id: MOCK_USER.id,
              name: MOCK_USER.name,
              image: mockPlayers[MOCK_USER.id]?.image ?? null,
            });
          }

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
        if (team) {
          team.members = team.members.filter((member) => member.id !== MOCK_USER.id);
        }
        game.myTeamId = null;
      }
      return new Response(null, { status: 204 });
    }

    return originalFetch(input, init);
  };
}
