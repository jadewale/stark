// Results API over HTTP. Games are inserted directly (the admin API only creates future games).
import { randomUUID } from 'node:crypto';
import { EVENTS } from '@stark/shared';
import { inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ADMIN_KEY_HEADER } from '../../src/auth/guards';
import { db, schema } from '../../src/db';
import { sendEvent } from '../../src/inngest/client';
import { freeSlot, insertGameWithTeams, insertMember } from '../helpers/factories';
import { signIn } from '../helpers/session';
import { createTestApp } from '../helpers/test-app';

vi.mock('../../src/inngest/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/inngest/client')>()),
  sendEvent: vi.fn(async () => ({ ids: ['evt'] })),
}));

let t: Awaited<ReturnType<typeof createTestApp>>;
const created = { games: [] as string[], users: [] as string[] };
const key = () => ({ [ADMIN_KEY_HEADER]: process.env.ADMIN_API_KEY! });

/** A start time in the 1990s, on a 10h grid so it rarely clashes with another test's past game. */
const pastSlot = () => new Date(Date.UTC(1990, 0, 1) + Math.floor(Math.random() * 8_000) * 10 * 3600_000);

beforeAll(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  vi.mocked(sendEvent).mockClear();
  if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users));
  created.games = [];
  created.users = [];
});
afterAll(() => t.app.close());

async function setup(startsAt = pastSlot()) {
  const { user, game, teams } = await insertGameWithTeams(db, { startsAt });
  created.games.push(game.id);
  created.users.push(user.id);
  await insertMember(db, { gameId: game.id, teamId: teams[0].id, userId: user.id });
  return { user, game, reds: teams[0], blues: teams[1], cookie: await signIn(db, user.id) };
}

describe('admin results API', () => {
  it('401s without the admin key', async () => {
    const { game, user } = await setup();
    await t.http.put(`/api/admin/games/${game.id}/result`).send({ redGoals: 1, blueGoals: 0 }).expect(401);
    await t.http.put(`/api/admin/games/${game.id}/players/${user.id}/stats`).set(ADMIN_KEY_HEADER, 'wrong').send({}).expect(401);
  });

  it("409s before the game has ended", async () => {
    const { game, user } = await setup(freeSlot());
    const res = await t.http.put(`/api/admin/games/${game.id}/result`).set(key()).send({ redGoals: 1, blueGoals: 0 }).expect(409);
    expect(res.body.message).toBe("Game hasn't ended");
    await t.http.put(`/api/admin/games/${game.id}/players/${user.id}/stats`).set(key()).send({ goals: 1 }).expect(409);
  });

  it('PUT result as a form stores scores by jersey colour and sends game/result-posted', async () => {
    const { game } = await setup();
    const res = await t.http
      .put(`/api/admin/games/${game.id}/result`)
      .set(key())
      .type('form')
      .send({ redGoals: '1', blueGoals: '3', greenGoals: '', notes: 'Late winner', postedBy: '' })
      .expect(200);
    expect(res.body).toMatchObject({ gameId: game.id, notes: 'Late winner', postedBy: null });
    expect(res.body.scores.map((s: { name: string; goals: number; outcome: string }) => [s.name, s.goals, s.outcome])).toEqual([
      ['Blues', 3, 'win'],
      ['Reds', 1, 'loss'],
    ]);
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.gameResultPosted, { gameId: game.id, postedAt: res.body.postedAt }, expect.anything());
  });

  it.each([
    ['a missing team score', { redGoals: 1 }],
    ['a colour not in the game', { redGoals: 1, blueGoals: 0, blackGoals: 1 }],
    ['negative goals', { redGoals: -1, blueGoals: 0 }],
    ['an unknown field', { redGoals: 1, blueGoals: 0, venue: 'Hackney' }],
  ])('PUT result 400s for %s', async (_, body) => {
    const { game } = await setup();
    await t.http.put(`/api/admin/games/${game.id}/result`).set(key()).send(body).expect(400);
  });

  it('PUT result 404s for an unknown game', async () => {
    await t.http.put(`/api/admin/games/${randomUUID()}/result`).set(key()).send({ redGoals: 1 }).expect(404);
  });

  it('PUT stats as a form coerces numbers and booleans; blanks default to 0 / false', async () => {
    const { game, user, reds } = await setup();
    const res = await t.http
      .put(`/api/admin/games/${game.id}/players/${user.id}/stats`)
      .set(key())
      .type('form')
      .send({ goals: '2', assists: '', cleanSheet: 'false', motm: 'true' })
      .expect(200);
    expect(res.body).toEqual({ userId: user.id, name: user.name, teamId: reds.id, goals: 2, assists: 0, cleanSheet: false, motm: true });
  });

  it("PUT stats 404s for a player who isn't in the game", async () => {
    const { game } = await setup();
    await t.http.put(`/api/admin/games/${game.id}/players/${randomUUID()}/stats`).set(key()).send({ goals: 1 }).expect(404);
  });

  it('documents both PUTs form first, with a field per jersey colour', async () => {
    const doc = (await t.http.get('/api/docs-json').expect(200)).body;
    const result = doc.paths['/api/admin/games/{id}/result'].put.requestBody.content;
    expect(Object.keys(result)).toEqual(['application/x-www-form-urlencoded', 'application/json']);
    const stats = doc.paths['/api/admin/games/{id}/players/{userId}/stats'].put.requestBody.content;
    expect(Object.keys(stats)).toEqual(['application/x-www-form-urlencoded', 'application/json']);
    const dto = doc.components.schemas.PostResultDto;
    expect(Object.keys(dto.properties)).toEqual(
      expect.arrayContaining(['redGoals', 'blueGoals', 'greenGoals', 'yellowGoals', 'whiteGoals', 'blackGoals', 'notes']),
    );
    expect(dto.properties.redGoals).toMatchObject({ type: 'integer', minimum: 0, maximum: 99 });
    expect(doc.components.schemas.PlayerStatsDto.properties.motm.type).toBe('boolean');
  });
});

describe('GET /api/games/:id/result', () => {
  it('401s when signed out', async () => {
    const { game } = await setup();
    await t.http.get(`/api/games/${game.id}/result`).expect(401);
  });

  it('404s until posted, then shows scores and player stats', async () => {
    const { game, user, cookie } = await setup();
    await t.http.get(`/api/games/${game.id}/result`).set('Cookie', cookie).expect(404);
    await t.http.put(`/api/admin/games/${game.id}/players/${user.id}/stats`).set(key()).send({ goals: 2, motm: true }).expect(200);
    await t.http.put(`/api/admin/games/${game.id}/result`).set(key()).send({ redGoals: 2, blueGoals: 2 }).expect(200);

    const res = await t.http.get(`/api/games/${game.id}/result`).set('Cookie', cookie).expect(200);
    expect(res.body.scores.map((s: { outcome: string }) => s.outcome)).toEqual(['draw', 'draw']);
    expect(res.body.playerStats).toEqual([expect.objectContaining({ userId: user.id, goals: 2, motm: true })]);
  });
});
