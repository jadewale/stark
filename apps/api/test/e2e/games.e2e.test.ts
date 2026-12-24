import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { db, schema } from '../../src/db';
import { insertGameWithTeams, insertMember, insertUser } from '../helpers/factories';
import { signIn } from '../helpers/session';
import { createTestApp } from '../helpers/test-app';

describe('player games endpoints', () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  const created = { games: [] as string[], users: [] as string[] };

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.app.close());
  afterEach(async () => {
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

  it('lists the game, joins a team, and shows it as mine', async () => {
    const { reds, join, mine } = await setup();
    expect((await mine()).myTeamId).toBeNull();

    await join(reds.id).expect(204);
    const game = await mine();
    expect(game.myTeamId).toBe(reds.id);
    expect(game.teams.find((team: { id: string }) => team.id === reds.id).memberCount).toBe(1);
  });

  it('answers 409 for a second team in the same game', async () => {
    const { reds, blues, join } = await setup();
    await join(reds.id).expect(204);
    const res = await join(blues.id).expect(409);
    expect(res.body.message).toBe('You are already on a team in this game');
  });

  it('answers 409 when the team is full', async () => {
    const { game, reds, join } = await setup({ maxSquadSize: 5 });
    for (let i = 0; i < 5; i++) {
      const filler = await insertUser(db);
      created.users.push(filler.id);
      await insertMember(db, { gameId: game.id, teamId: reds.id, userId: filler.id });
    }
    expect((await join(reds.id).expect(409)).body.message).toBe('Team is full');
  });

  it('answers 404 for a team that is not in the game', async () => {
    const { join } = await setup();
    expect((await join(randomUUID()).expect(404)).body.message).toBe('Team not found in this game');
  });

  it('leaves, and leaving again is still 204', async () => {
    const { game, reds, cookie, join, mine } = await setup();
    await join(reds.id).expect(204);
    await t.http.delete(`/api/games/${game.id}/membership`).set('cookie', cookie).expect(204);
    await t.http.delete(`/api/games/${game.id}/membership`).set('cookie', cookie).expect(204);
    expect((await mine()).myTeamId).toBeNull();
  });

  it('answers 400 for a malformed id', async () => {
    const { game, cookie } = await setup();
    await t.http.post(`/api/games/${game.id}/teams/not-a-uuid/join`).set('cookie', cookie).expect(400);
  });
});
