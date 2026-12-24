// Team of the Week over HTTP, and the Inngest function against stark_test with FakeTeamSelector.
// No OpenAI call is ever made: sendEvent is mocked and the function gets the fake selector.
import { EVENTS } from '@stark/shared';
import { inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ADMIN_KEY_HEADER } from '../../src/auth/guards';
import { db, schema } from '../../src/db';
import { sendEvent } from '../../src/inngest/client';
import { DrizzlePlayersRepository } from '../../src/players/players.repository';
import { pickTeamOfTheWeek } from '../../src/team-of-the-week/team-of-the-week.function';
import { DrizzleTeamOfTheWeekRepository } from '../../src/team-of-the-week/team-of-the-week.repository';
import { insertGameWithTeams, insertMember, insertUser } from '../helpers/factories';
import { FakeTeamSelector, fakeStep } from '../helpers/fake-team-selector';
import { signIn } from '../helpers/session';
import { createTestApp } from '../helpers/test-app';

vi.mock('../../src/inngest/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/inngest/client')>()),
  sendEvent: vi.fn(async () => ({ ids: ['evt-1'] })),
}));

let t: Awaited<ReturnType<typeof createTestApp>>;
const created = { games: [] as string[], users: [] as string[], weeks: [] as string[] };
const key = () => ({ [ADMIN_KEY_HEADER]: process.env.ADMIN_API_KEY! });

beforeAll(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  vi.mocked(sendEvent).mockClear();
  if (created.weeks.length) await db.delete(schema.teamOfTheWeek).where(inArray(schema.teamOfTheWeek.weekStart, created.weeks));
  if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users));
  created.games = [];
  created.users = [];
  created.weeks = [];
});
afterAll(() => t.app.close());

/** A random Monday in the 1970s, so no other test's games share the week. */
function randomWeek() {
  const start = new Date(Date.UTC(1970, 0, 5) + Math.floor(Math.random() * 500) * 7 * 86400_000); // 1970-01-05 was a Monday
  return { weekStart: start.toISOString().slice(0, 10), start };
}

async function signedIn() {
  const u = await insertUser(db);
  created.users.push(u.id);
  return signIn(db, u.id);
}

describe('POST /api/admin/team-of-the-week', () => {
  it('401s without the admin key', async () => {
    await t.http.post('/api/admin/team-of-the-week').send({}).expect(401);
  });

  it('queues the week from a form with 202 and the event id, without picking anything', async () => {
    const res = await t.http.post('/api/admin/team-of-the-week').set(key()).type('form').send({ weekStart: '2026-12-14' }).expect(202);
    expect(res.body).toEqual({ weekStart: '2026-12-14', eventId: 'team-of-week-2026-12-14', status: 'queued' });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.teamOfWeekRequested, { weekStart: '2026-12-14' }, { id: 'team-of-week-2026-12-14' });
  });

  it('defaults a blank week to the last full week', async () => {
    const res = await t.http.post('/api/admin/team-of-the-week').set(key()).type('form').send({ weekStart: '' }).expect(202);
    expect(new Date(res.body.weekStart).getUTCDay()).toBe(1);
  });

  it('400s for a day that is not a Monday', async () => {
    await t.http.post('/api/admin/team-of-the-week').set(key()).send({ weekStart: '2026-12-15' }).expect(400);
  });

  it('documents a form first, with a date field', async () => {
    const doc = (await t.http.get('/api/docs-json').expect(200)).body;
    const content = doc.paths['/api/admin/team-of-the-week'].post.requestBody.content;
    expect(Object.keys(content)).toEqual(['application/x-www-form-urlencoded', 'application/json']);
    expect(doc.components.schemas.RequestTeamOfTheWeekDto.properties.weekStart).toMatchObject({ type: 'string', format: 'date' });
  });
});

describe('team-of-the-week function, then the read endpoints', () => {
  it('401s when signed out', async () => {
    await t.http.get('/api/team-of-the-week/latest').expect(401);
    await t.http.get('/api/team-of-the-week?week=2026-12-14').expect(401);
  });

  it('picks from the week players with ratings and results, stores it, and serves it by week', async () => {
    const { weekStart, start } = randomWeek();
    created.weeks.push(weekStart);
    const { user: first, game, teams } = await insertGameWithTeams(db, { startsAt: new Date(start.getTime() + 86400_000) });
    created.games.push(game.id);
    created.users.push(first.id);
    const players = [first];
    for (let i = 1; i < 6; i++) {
      const u = await insertUser(db, { name: `Player ${i}` });
      created.users.push(u.id);
      players.push(u);
    }
    for (const [i, p] of players.entries()) await insertMember(db, { gameId: game.id, teamId: teams[i % 2].id, userId: p.id });
    // Player 5 is the best rated, so the fake (which takes the top of the list) makes them the keeper.
    await db.insert(schema.playerRatings).values({ raterId: first.id, subjectId: players[5].id, attributeKey: 'pace.acceleration', stars: 5 });
    const [result] = await db.insert(schema.gameResults).values({ gameId: game.id }).returning();
    await db.insert(schema.teamScores).values([
      { resultId: result.id, teamId: teams[0].id, goals: 3 },
      { resultId: result.id, teamId: teams[1].id, goals: 1 },
    ]);

    const selector = new FakeTeamSelector();
    const deps = { repo: new DrizzleTeamOfTheWeekRepository(), ratings: new DrizzlePlayersRepository(), selector };
    await expect(pickTeamOfTheWeek(deps, weekStart, fakeStep())).resolves.toMatchObject({ status: 'picked', formation: '1-2-1-1' });
    expect(selector.calls[0].input.candidates).toHaveLength(6);
    expect(selector.calls[0].input.candidates[0]).toMatchObject({ userId: players[5].id, overall: 5, wins: 0, losses: 1 });

    const cookie = await signedIn();
    const res = await t.http.get(`/api/team-of-the-week?week=${weekStart}`).set('Cookie', cookie).expect(200);
    expect(res.body).toMatchObject({ weekStart, format: 'five_a_side', formation: '1-2-1-1', model: 'fake-model' });
    expect(res.body.players).toHaveLength(5);
    expect(res.body.players[0]).toMatchObject({ userId: players[5].id, name: 'Player 5', position: 'GK', overall: 5, games: 1 });

    // A second run for the same week is skipped without asking the model.
    await expect(pickTeamOfTheWeek(deps, weekStart, fakeStep())).resolves.toEqual({ status: 'already_picked', weekStart });
    expect(selector.calls).toHaveLength(1);
  }, 30_000); // a dozen inserts against the remote stark_test

  it('404s for a week with no team, and 400s for a week that is not a Monday', async () => {
    const cookie = await signedIn();
    await t.http.get(`/api/team-of-the-week?week=${randomWeek().weekStart}`).set('Cookie', cookie).expect(404);
    await t.http.get('/api/team-of-the-week?week=2026-12-15').set('Cookie', cookie).expect(400);
  });
});
