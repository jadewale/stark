// DrizzleResultsRepository opens its own transactions, so these tests delete what they create in afterEach.
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { db, schema } from '../../src/db';
import { DrizzleResultsRepository } from '../../src/results/results.repository';
import { expectConstraint } from '../helpers/db';
import { insertGameWithTeams, insertMember, insertUser } from '../helpers/factories';

const repo = new DrizzleResultsRepository();
const created = { games: [] as string[], users: [] as string[] };
const noStats = { goals: 0, assists: 0, cleanSheet: false, motm: false };

afterEach(async () => {
  if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users));
  created.games = [];
  created.users = [];
});

async function setup() {
  const { user, game, teams } = await insertGameWithTeams(db);
  created.games.push(game.id);
  created.users.push(user.id);
  const [reds, blues] = teams;
  const other = await insertUser(db, { name: 'Bo' });
  created.users.push(other.id);
  await insertMember(db, { gameId: game.id, teamId: reds.id, userId: user.id });
  await insertMember(db, { gameId: game.id, teamId: blues.id, userId: other.id });
  return { me: user, other, game, reds, blues };
}

describe('DrizzleResultsRepository', () => {
  it('finds the game with its teams', async () => {
    const { game, reds, blues } = await setup();
    const found = await repo.findGame(game.id);
    expect(found).toMatchObject({ id: game.id, format: 'five_a_side', endsAt: game.endsAt });
    expect(found?.teams.map((t) => t.id).sort()).toEqual([reds.id, blues.id].sort());
  });

  it('saves a result, then replaces it and its scores on a second save', async () => {
    const { game, reds, blues } = await setup();
    await repo.saveResult(game.id, { postedBy: 'Ada', notes: 'first', scores: [{ teamId: reds.id, goals: 1 }, { teamId: blues.id, goals: 0 }] });
    const first = await repo.getResult(game.id);
    await repo.saveResult(game.id, { postedBy: null, notes: 'fixed', scores: [{ teamId: reds.id, goals: 2 }, { teamId: blues.id, goals: 2 }] });
    const second = await repo.getResult(game.id);

    expect(second).toMatchObject({ postedBy: null, notes: 'fixed' });
    expect(second!.scores.map((s) => [s.name, s.goals]).sort()).toEqual([['Blues', 2], ['Reds', 2]]);
    expect(second!.postedAt.getTime()).toBeGreaterThanOrEqual(first!.postedAt.getTime());
    const rows = await db.select().from(schema.gameResults).where(inArray(schema.gameResults.gameId, [game.id]));
    expect(rows).toHaveLength(1);
  });

  it('returns undefined when no result is posted', async () => {
    const { game } = await setup();
    expect(await repo.getResult(game.id)).toBeUndefined();
  });

  it('rejects a negative score', async () => {
    const { game, reds } = await setup();
    await expectConstraint(repo.saveResult(game.id, { postedBy: null, notes: null, scores: [{ teamId: reds.id, goals: -1 }] }), 'team_scores_goals_range');
  });

  it('saves stats for a member and replaces them on a second save', async () => {
    const { me, game, reds } = await setup();
    expect(await repo.saveStats(game.id, me.id, { ...noStats, goals: 2 })).toBe('saved');
    expect(await repo.saveStats(game.id, me.id, { ...noStats, assists: 1 })).toBe('saved');
    expect(await repo.listStats(game.id)).toEqual([
      { userId: me.id, name: me.name, teamId: reds.id, goals: 0, assists: 1, cleanSheet: false, motm: false },
    ]);
  });

  it('refuses stats for someone not in the game, and the database refuses them too', async () => {
    const { game } = await setup();
    const stranger = await insertUser(db);
    created.users.push(stranger.id);
    expect(await repo.saveStats(game.id, stranger.id, noStats)).toBe('not_member');
    await expectConstraint(db.insert(schema.playerMatchStats).values({ gameId: game.id, userId: stranger.id }), 'player_match_stats_member');
  });

  it('moves man of the match to the latest pick, and allows only one', async () => {
    const { me, other, game } = await setup();
    await repo.saveStats(game.id, me.id, { ...noStats, motm: true });
    await repo.saveStats(game.id, other.id, { ...noStats, goals: 1, motm: true });
    const motm = (await repo.listStats(game.id)).filter((s) => s.motm).map((s) => s.userId);
    expect(motm).toEqual([other.id]);
    await expectConstraint(
      db.update(schema.playerMatchStats).set({ motm: true }).where(inArray(schema.playerMatchStats.userId, [me.id])),
      'player_match_stats_one_motm',
    );
  });

  it('lists stats most goals first', async () => {
    const { me, other, game } = await setup();
    await repo.saveStats(game.id, me.id, { ...noStats, goals: 1 });
    await repo.saveStats(game.id, other.id, { ...noStats, goals: 3 });
    expect((await repo.listStats(game.id)).map((s) => s.userId)).toEqual([other.id, me.id]);
  });

  it('drops a player stats when they leave the game', async () => {
    const { me, game } = await setup();
    await repo.saveStats(game.id, me.id, noStats);
    await db.delete(schema.teamMembers).where(inArray(schema.teamMembers.userId, [me.id]));
    expect(await repo.listStats(game.id)).toEqual([]);
  });
});
