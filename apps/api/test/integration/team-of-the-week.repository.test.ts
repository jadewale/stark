// DrizzleTeamOfTheWeekRepository opens its own transactions, so these tests delete what they create in afterEach.
import { eq, inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { db, schema } from '../../src/db';
import { DrizzleTeamOfTheWeekRepository, type NewTeamOfTheWeek } from '../../src/team-of-the-week/team-of-the-week.repository';
import { insertGameWithTeams, insertMember, insertUser } from '../helpers/factories';

const repo = new DrizzleTeamOfTheWeekRepository();
const created = { games: [] as string[], users: [] as string[], weeks: [] as string[] };

afterEach(async () => {
  if (created.weeks.length) await db.delete(schema.teamOfTheWeek).where(inArray(schema.teamOfTheWeek.weekStart, created.weeks));
  if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users));
  created.games = [];
  created.users = [];
  created.weeks = [];
});

/** A random Monday in the 1980s, so no other test's games or teams share the week. */
function randomWeek(): { weekStart: string; start: Date; end: Date } {
  const start = new Date(Date.UTC(1980, 0, 7) + Math.floor(Math.random() * 400) * 7 * 86400_000); // 1980-01-07 was a Monday
  return { weekStart: start.toISOString().slice(0, 10), start, end: new Date(start.getTime() + 7 * 86400_000) };
}

async function user(name: string) {
  const u = await insertUser(db, { name });
  created.users.push(u.id);
  return u;
}

function team(weekStart: string, userIds: string[]): NewTeamOfTheWeek {
  created.weeks.push(weekStart);
  const positions = ['GK', 'DEF', 'DEF', 'MID', 'FWD'] as const;
  return {
    weekStart,
    format: 'five_a_side',
    formation: '1-2-1-1',
    summary: 'A good week.',
    model: 'fake-model',
    players: userIds.map((userId, i) => ({
      userId,
      position: positions[i],
      reason: `Reason ${i}`,
      overall: i === 0 ? null : 4.25,
      games: 1,
      wins: 1,
      goals: i,
      assists: 0,
      cleanSheets: 0,
      motm: 0,
    })),
  };
}

describe('DrizzleTeamOfTheWeekRepository', () => {
  it('weekData returns the week games with scores, and every member with their stats or zeros', async () => {
    const { weekStart: _, start, end } = randomWeek();
    const { user: ada, game, teams } = await insertGameWithTeams(db, { startsAt: new Date(start.getTime() + 2 * 86400_000) });
    created.games.push(game.id);
    created.users.push(ada.id);
    const bo = await user('Bo');
    await insertMember(db, { gameId: game.id, teamId: teams[0].id, userId: ada.id });
    await insertMember(db, { gameId: game.id, teamId: teams[1].id, userId: bo.id });
    await db.insert(schema.playerMatchStats).values({ gameId: game.id, userId: ada.id, goals: 2, motm: true });
    const [result] = await db.insert(schema.gameResults).values({ gameId: game.id }).returning();
    await db.insert(schema.teamScores).values([
      { resultId: result.id, teamId: teams[0].id, goals: 2 },
      { resultId: result.id, teamId: teams[1].id, goals: 1 },
    ]);
    // A game in the next week doesn't count.
    const later = await insertGameWithTeams(db, { startsAt: new Date(end.getTime() + 3600_000) });
    created.games.push(later.game.id);
    created.users.push(later.user.id);

    const week = await repo.weekData(start, end);
    expect(week.games).toEqual([
      { id: game.id, format: 'five_a_side', scores: expect.arrayContaining([{ teamId: teams[0].id, goals: 2 }, { teamId: teams[1].id, goals: 1 }]) },
    ]);
    expect(week.appearances.sort((a, b) => a.name.localeCompare(b.name))).toEqual([
      { gameId: game.id, userId: bo.id, name: 'Bo', teamId: teams[1].id, goals: 0, assists: 0, cleanSheet: false, motm: false },
      { gameId: game.id, userId: ada.id, name: ada.name, teamId: teams[0].id, goals: 2, assists: 0, cleanSheet: false, motm: true },
    ].sort((a, b) => a.name.localeCompare(b.name)));
  });

  it('weekData is empty for a week with no games', async () => {
    const { start, end } = randomWeek();
    expect(await repo.weekData(start, end)).toEqual({ games: [], appearances: [] });
  });

  it('saves a team and reads it back GK first, by week and as latest', async () => {
    const users = await Promise.all(['Gk', 'Def1', 'Def2', 'Mid', 'Fwd'].map(user));
    const weekStart = '2999-12-30'; // a Monday later than any real week, so it is the latest
    await repo.save(team(weekStart, users.map((u) => u.id).reverse()));

    const found = await repo.find(weekStart);
    expect(found).toMatchObject({ weekStart, format: 'five_a_side', formation: '1-2-1-1', summary: 'A good week.', model: 'fake-model' });
    expect(found!.players.map((p) => p.position)).toEqual(['GK', 'DEF', 'DEF', 'MID', 'FWD']);
    expect(found!.players[0]).toMatchObject({ userId: users[4].id, name: 'Fwd', image: null, overall: null, reason: 'Reason 0' });
    expect(found!.players[1].overall).toBe(4.25);
    expect((await repo.latest())?.weekStart).toBe(weekStart);
  });

  it('replaces the team when the same week is saved again', async () => {
    const users = await Promise.all(['A', 'B', 'C', 'D', 'E'].map(user));
    const { weekStart } = randomWeek();
    await repo.save(team(weekStart, users.map((u) => u.id)));
    await repo.save({ ...team(weekStart, users.map((u) => u.id)), summary: 'Second pick.' });
    expect((await repo.find(weekStart))?.summary).toBe('Second pick.');
    expect(await db.select().from(schema.teamOfTheWeek).where(eq(schema.teamOfTheWeek.weekStart, weekStart))).toHaveLength(1);
  });

  it('find returns undefined for a week with no team', async () => {
    expect(await repo.find(randomWeek().weekStart)).toBeUndefined();
  });
});
