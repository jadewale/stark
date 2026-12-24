import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { EVENTS } from '@stark/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, schema } from '../../src/db';
import { sendEvent } from '../../src/inngest/client';
import { insertGameWithTeams, insertMember } from '../helpers/factories';
import { signIn } from '../helpers/session';
import { createTestApp } from '../helpers/test-app';

// The join itself runs in Inngest (unit-tested in process-join-request, and live in test/live/join-queue.mjs);
// here the endpoint only has to queue it.
vi.mock('../../src/inngest/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/inngest/client')>()),
  sendEvent: vi.fn(),
}));

describe('player games endpoints', () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  const created = { games: [] as string[], users: [] as string[] };

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.app.close());
  afterEach(async () => {
    vi.mocked(sendEvent).mockReset();
    if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games));
    if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users));
    created.games = [];
    created.users = [];
  });

  /** A signed-in player and a game with Reds and Blues. */
  async function setup(game: Parameters<typeof insertGameWithTeams>[1] = {}) {
    const result = await insertGameWithTeams(db, game);
    created.games.push(result.game.id);
    created.users.push(result.user.id);
    const cookie = await signIn(db, result.user.id);
    const [reds, blues] = result.teams;
    const join = (teamId: string) => t.http.post(`/api/games/${result.game.id}/teams/${teamId}/join`).set('cookie', cookie);
    const mine = async () => (await t.http.get('/api/games').set('cookie', cookie).expect(200)).body.find((g: { id: string }) => g.id === result.game.id);
    return { ...result, cookie, reds, blues, join, mine };
  }

  it('answers 401 when signed out', async () => {
    await t.http.get('/api/games').expect(401);
    await t.http.post(`/api/games/${randomUUID()}/teams/${randomUUID()}/join`).expect(401);
    await t.http.delete(`/api/games/${randomUUID()}/membership`).expect(401);
  });

  it('lists the game with team fill and my team', async () => {
    const { user, game, reds, mine } = await setup();
    expect((await mine()).myTeamId).toBeNull();

    await insertMember(db, { gameId: game.id, teamId: reds.id, userId: user.id });
    const listed = await mine();
    expect(listed.myTeamId).toBe(reds.id);
    expect(listed.teams.map((team: { name: string; memberCount: number }) => [team.name, team.memberCount])).toEqual([
      ['Blues', 0],
      ['Reds', 1],
    ]);
    expect(listed.teams[1].members).toEqual([{ id: user.id, name: user.name, image: user.image }]);
  });

  it('answers 202 for a join and queues it for process-join-request', async () => {
    const { user, game, reds, join } = await setup();
    const res = await join(reds.id).expect(202);

    expect(res.body).toEqual({ requestId: expect.any(String), status: 'queued' });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.gameJoinRequested, {
      requestId: res.body.requestId,
      userId: user.id,
      gameId: game.id,
      teamId: reds.id,
    });
  });

  it('leaves, and leaving again is still 204', async () => {
    const { user, game, reds, cookie, mine } = await setup();
    await insertMember(db, { gameId: game.id, teamId: reds.id, userId: user.id });
    await t.http.delete(`/api/games/${game.id}/membership`).set('cookie', cookie).expect(204);
    await t.http.delete(`/api/games/${game.id}/membership`).set('cookie', cookie).expect(204);
    expect((await mine()).myTeamId).toBeNull();
  });

  it('answers 400 for a malformed id', async () => {
    const { game, cookie } = await setup();
    await t.http.post(`/api/games/${game.id}/teams/not-a-uuid/join`).set('cookie', cookie).expect(400);
    expect(sendEvent).not.toHaveBeenCalled();
  });
});
