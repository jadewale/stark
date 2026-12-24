// The MCP server over HTTP, driven by the official SDK client against the real app on a random port.
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { INestApplication } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { EVENTS } from '@stark/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';
import { ADMIN_KEY_HEADER } from '../../src/auth/guards';
import { db, schema } from '../../src/db';
import { sendEvent } from '../../src/inngest/client';
import { freeSlot, hoursAfter, insertGameWithTeams, insertMember, insertUser } from '../helpers/factories';
import { signIn } from '../helpers/session';

// The join itself runs in Inngest (see process-join-request); here join_team only has to queue it.
vi.mock('../../src/inngest/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/inngest/client')>()),
  sendEvent: vi.fn(),
}));

let app: INestApplication;
let base: string;
const created = { games: [] as string[], users: [] as string[] };
const adminHeaders = () => ({ [ADMIN_KEY_HEADER]: process.env.ADMIN_API_KEY! });

beforeAll(async () => {
  app = await createApp({ logger: false });
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});
afterEach(async () => {
  if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games.splice(0)));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users.splice(0)));
});
afterAll(() => app.close());

async function connect(headers: Record<string, string>) {
  const client = new Client({ name: 'stark-e2e', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), { requestInit: { headers } }));
  return client;
}

/** A signed-in player with a fresh MCP token, made through POST /api/me/mcp-tokens. */
async function player() {
  const user = await insertUser(db);
  created.users.push(user.id);
  const res = await fetch(`${base}/api/me/mcp-tokens`, {
    method: 'POST',
    headers: { cookie: await signIn(db, user.id), 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'e2e' }),
  });
  expect(res.status).toBe(201);
  const { token } = (await res.json()) as { token: string };
  return { user, token, headers: { authorization: `Bearer ${token}` } };
}

const names = async (client: Client) => (await client.listTools()).tools.map((t) => t.name).sort();
const text = (result: Awaited<ReturnType<Client['callTool']>>) => (result.content as { text: string }[])[0].text;
const data = (result: Awaited<ReturnType<Client['callTool']>>) => JSON.parse(text(result));

function gameArgs(startsAt = freeSlot()) {
  return {
    name: 'MCP 5s',
    format: 'five_a_side',
    startsAt: startsAt.toISOString(),
    endsAt: hoursAfter(startsAt, 1).toISOString(),
    maxSquadSize: 7,
    teams: [
      { name: 'Reds', jerseyColor: 'red' },
      { name: 'Blues', jerseyColor: 'blue' },
    ],
  };
}

describe('MCP server', () => {
  it('401s without credentials, or with a wrong admin key or token', async () => {
    const post = (headers: Record<string, string>) =>
      fetch(`${base}/api/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
    expect((await post({})).status).toBe(401);
    expect((await post({ [ADMIN_KEY_HEADER]: 'wrong' })).status).toBe(401);
    expect((await post({ authorization: 'Bearer stark_mcp_not-a-real-token' })).status).toBe(401);
    await expect(connect({})).rejects.toThrow();
  });

  it('lists admin tools for the admin key and player tools for a player token', async () => {
    const admin = await connect(adminHeaders());
    expect(await names(admin)).toEqual(['create_game', 'delete_game', 'get_game', 'list_games', 'list_players']);
    const { headers } = await player();
    const me = await connect(headers);
    expect(await names(me)).toEqual(['join_team', 'leave_team', 'list_upcoming_games', 'my_games', 'my_profile']);
  });

  it('never accepts a player token as the admin key, or the admin key as a player token', async () => {
    const { token } = await player();
    await expect(connect({ [ADMIN_KEY_HEADER]: token })).rejects.toThrow();
    await expect(connect({ authorization: `Bearer ${process.env.ADMIN_API_KEY}` })).rejects.toThrow();
    // A valid key decides on its own: the admin key with a player token is still admin-only.
    const both = await connect({ ...adminHeaders(), authorization: `Bearer ${token}` });
    expect(await names(both)).not.toContain('my_profile');
  });

  it("a player can't call an admin tool, and an admin can't call a player tool", async () => {
    const { headers } = await player();
    const me = await connect(headers);
    const asPlayer = await me.callTool({ name: 'create_game', arguments: gameArgs() }).catch((e: Error) => e);
    expect(asPlayer instanceof Error ? asPlayer.message : text(asPlayer)).toMatch(/create_game/);

    const admin = await connect(adminHeaders());
    const asAdmin = await admin.callTool({ name: 'my_profile', arguments: {} }).catch((e: Error) => e);
    expect(asAdmin instanceof Error ? asAdmin.message : text(asAdmin)).toMatch(/my_profile/);
  });

  it('admin creates a game, sees it, and gets a friendly error for a clash', async () => {
    const admin = await connect(adminHeaders());
    const start = freeSlot();
    const game = data(await admin.callTool({ name: 'create_game', arguments: gameArgs(start) }));
    created.games.push(game.id);
    expect(game).toMatchObject({ name: 'MCP 5s', format: 'five_a_side', playersPerSide: 5 });
    expect(data(await admin.callTool({ name: 'get_game', arguments: { gameId: game.id } })).teams).toHaveLength(2);

    const clash = await admin.callTool({ name: 'create_game', arguments: gameArgs(hoursAfter(start, 1)) });
    expect(clash.isError).toBe(true);
    expect(text(clash)).toBe(`Games must start at least 2 hours apart. "MCP 5s" starts at ${start.toISOString()}.`);
    expect(clash.structuredContent).toMatchObject({ error: { status: 409, conflictingGame: { id: game.id } } });
  });

  it('rejects create_game input outside the enums before reaching the service', async () => {
    const admin = await connect(adminHeaders());
    const result = await admin
      .callTool({ name: 'create_game', arguments: { ...gameArgs(), format: 'seven_a_side' } })
      .catch((e: Error) => e);
    expect(result instanceof Error ? result.message : text(result)).toMatch(/format/);
  });

  it('a player queues a join, sees the team in my_games once it lands, and leaves', async () => {
    const { user, headers } = await player();
    const { game, teams, user: other } = await insertGameWithTeams(db);
    created.games.push(game.id);
    created.users.push(other.id);
    const me = await connect(headers);

    expect(data(await me.callTool({ name: 'my_profile', arguments: {} }))).toMatchObject({ id: user.id, email: user.email });
    const queued = data(await me.callTool({ name: 'join_team', arguments: { gameId: game.id, teamId: teams[0].id } }));
    expect(queued).toEqual({ status: 'queued', requestId: expect.any(String), gameId: game.id, teamId: teams[0].id });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.gameJoinRequested, {
      requestId: queued.requestId,
      userId: user.id,
      gameId: game.id,
      teamId: teams[0].id,
    });

    // What process-join-request does when the join succeeds.
    await insertMember(db, { gameId: game.id, teamId: teams[0].id, userId: user.id });
    const [mine] = data(await me.callTool({ name: 'my_games', arguments: {} }));
    expect(mine).toMatchObject({ id: game.id, myTeamId: teams[0].id, myTeam: { name: teams[0].name } });

    await me.callTool({ name: 'leave_team', arguments: { gameId: game.id } });
    expect(data(await me.callTool({ name: 'my_games', arguments: {} }))).toEqual([]);
  });

  it('stops accepting a revoked token', async () => {
    const { user, headers } = await player();
    const cookie = await signIn(db, user.id);
    const [token] = (await (await fetch(`${base}/api/me/mcp-tokens`, { headers: { cookie } })).json()) as { id: string }[];
    expect((await fetch(`${base}/api/me/mcp-tokens/${token.id}`, { method: 'DELETE', headers: { cookie } })).status).toBe(204);
    await expect(connect(headers)).rejects.toThrow();
  });
});
