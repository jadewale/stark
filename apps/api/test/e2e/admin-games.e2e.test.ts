// Admin games API over HTTP. Every game created here is deleted in afterEach.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN_KEY_HEADER } from '../../src/auth/guards';
import { freeSlot, hoursAfter } from '../helpers/factories';
import { createTestApp } from '../helpers/test-app';

let t: Awaited<ReturnType<typeof createTestApp>>;
const created: string[] = [];
const key = () => ({ [ADMIN_KEY_HEADER]: process.env.ADMIN_API_KEY! });

beforeAll(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  for (const id of created.splice(0)) await t.http.delete(`/api/admin/games/${id}`).set(key());
});
afterAll(() => t.app.close());

function body(startsAt = freeSlot()) {
  return {
    name: 'E2E 5s',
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

async function createGame(b = body()) {
  const res = await t.http.post('/api/admin/games').set(key()).send(b).expect(201);
  created.push(res.body.id);
  return res.body;
}

describe('admin games API', () => {
  it('401s without the admin key', async () => {
    await t.http.get('/api/admin/games').expect(401);
    await t.http.post('/api/admin/games').set(ADMIN_KEY_HEADER, 'wrong').send(body()).expect(401);
  });

  it('POST creates a game with its teams', async () => {
    const game = await createGame();
    expect(game).toMatchObject({ name: 'E2E 5s', format: 'five_a_side', playersPerSide: 5, maxSquadSize: 7 });
    expect(game.teams).toEqual([
      expect.objectContaining({ name: 'Blues', jerseyColor: 'blue', memberCount: 0, spotsLeft: 7, members: [] }),
      expect.objectContaining({ name: 'Reds', jerseyColor: 'red', memberCount: 0, spotsLeft: 7, members: [] }),
    ]);
  });

  it('POST 409s for a game within 2 hours of another, naming it', async () => {
    const start = freeSlot();
    const first = await createGame(body(start));
    const res = await t.http.post('/api/admin/games').set(key()).send(body(hoursAfter(start, 1.5))).expect(409);
    expect(res.body.conflictingGame).toMatchObject({ id: first.id, name: 'E2E 5s' });
  });

  it.each([
    ['a squad below players per side', { maxSquadSize: 4 }],
    ['a start in the past', { startsAt: '2020-01-01T10:00:00.000Z' }],
    ['one team', { teams: [{ name: 'Solo', jerseyColor: 'red' }] }],
    ['duplicate jersey colours', { teams: [{ name: 'A', jerseyColor: 'Red' }, { name: 'B', jerseyColor: 'red ' }] }],
    ['an unknown field', { venue: 'Hackney' }],
  ])('POST 400s for %s', async (_, override) => {
    await t.http.post('/api/admin/games').set(key()).send({ ...body(), ...override }).expect(400);
  });

  it('GET lists and fetches a game; 404 for an unknown id, 400 for a bad one', async () => {
    const game = await createGame();
    const list = await t.http.get('/api/admin/games').set(key()).expect(200);
    expect(list.body.map((g: { id: string }) => g.id)).toContain(game.id);
    const one = await t.http.get(`/api/admin/games/${game.id}`).set(key()).expect(200);
    expect(one.body).toMatchObject({ id: game.id, teams: [{ name: 'Blues' }, { name: 'Reds' }] });
    await t.http.get('/api/admin/games/00000000-0000-0000-0000-000000000000').set(key()).expect(404);
    await t.http.get('/api/admin/games/not-a-uuid').set(key()).expect(400);
  });

  it('PATCH renames and resizes; 400 for endsAt before startsAt', async () => {
    const game = await createGame();
    const res = await t.http.patch(`/api/admin/games/${game.id}`).set(key()).send({ name: 'Moved', maxSquadSize: 9 }).expect(200);
    expect(res.body).toMatchObject({ name: 'Moved', maxSquadSize: 9 });
    const before = new Date(new Date(game.startsAt).getTime() - 60_000).toISOString();
    await t.http.patch(`/api/admin/games/${game.id}`).set(key()).send({ endsAt: before }).expect(400);
  });

  it('PATCH 409s when moving a game into another one\'s slot', async () => {
    const start = freeSlot();
    await createGame(body(start));
    const other = await createGame(body(hoursAfter(start, 4)));
    await t.http
      .patch(`/api/admin/games/${other.id}`)
      .set(key())
      .send({ startsAt: hoursAfter(start, 1).toISOString(), endsAt: hoursAfter(start, 2).toISOString() })
      .expect(409);
  });

  it('DELETE removes a game, then 404s', async () => {
    const game = await createGame();
    await t.http.delete(`/api/admin/games/${game.id}`).set(key()).expect(204);
    await t.http.get(`/api/admin/games/${game.id}`).set(key()).expect(404);
    await t.http.delete(`/api/admin/games/${game.id}`).set(key()).expect(404);
  });
});
