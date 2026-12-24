// DrizzleGamesRepository opens its own transactions, so these tests delete what they create.
import { afterEach, describe, expect, it } from 'vitest';
import { DrizzleGamesRepository, type NewGame } from '../../src/admin/games.repository';
import { db, schema } from '../../src/db';
import { inArray } from 'drizzle-orm';
import { expectConstraint } from '../helpers/db';
import { freeSlot, hoursAfter, insertMember, insertUser } from '../helpers/factories';

const repo = new DrizzleGamesRepository();
const createdGames: string[] = [];
const createdUsers: string[] = [];

afterEach(async () => {
  if (createdGames.length) await db.delete(schema.games).where(inArray(schema.games.id, createdGames.splice(0)));
  if (createdUsers.length) await db.delete(schema.user).where(inArray(schema.user.id, createdUsers.splice(0)));
});

function newGame(startsAt = freeSlot()): NewGame {
  return { name: 'Repo test', format: 'five_a_side', maxSquadSize: 6, startsAt, endsAt: hoursAfter(startsAt, 1) };
}
const twoTeams = [
  { name: 'Reds', jerseyColor: 'red' },
  { name: 'Blues', jerseyColor: 'blue' },
];

async function create(game = newGame(), teams = twoTeams) {
  const id = await repo.createWithTeams(game, teams);
  createdGames.push(id);
  return id;
}

describe('DrizzleGamesRepository', () => {
  it('creates a game with its teams and reads it back with members', async () => {
    const id = await create();
    const game = await repo.get(id);
    expect(game).toMatchObject({ id, name: 'Repo test', maxSquadSize: 6 });
    // Teams inserted together share created_at, so they come back by name.
    expect(game!.teams.map((t) => t.name)).toEqual(['Blues', 'Reds']);

    const user = await insertUser(db, { name: 'Ada' });
    createdUsers.push(user.id);
    const redsId = game!.teams.find((t) => t.name === 'Reds')!.id;
    await insertMember(db, { gameId: id, teamId: redsId, userId: user.id });
    const reds = (await repo.get(id))!.teams.find((t) => t.id === redsId)!;
    expect(reds.members).toEqual([expect.objectContaining({ userId: user.id, name: 'Ada', joinedAt: expect.any(Date) })]);
  });

  it('creates nothing when a team insert fails (one transaction)', async () => {
    const game = newGame();
    await expectConstraint(
      repo.createWithTeams(game, [
        { name: 'A', jerseyColor: 'red' },
        { name: 'B', jerseyColor: 'red' },
      ]),
      'teams_game_jersey',
    );
    expect(await repo.findStartClash(game.startsAt)).toBeUndefined();
  });

  it('rejects a game within 2 hours of another with games_two_hours_apart', async () => {
    const start = freeSlot();
    await create(newGame(start));
    await expectConstraint(repo.createWithTeams(newGame(hoursAfter(start, 1.5)), twoTeams), 'games_two_hours_apart');
  });

  it('finds a start clash, but not the game itself when excluded', async () => {
    const start = freeSlot();
    const id = await create(newGame(start));
    expect(await repo.findStartClash(hoursAfter(start, 1))).toMatchObject({ id });
    expect(await repo.findStartClash(hoursAfter(start, 1), id)).toBeUndefined();
    expect(await repo.findStartClash(hoursAfter(start, 2))).toBeUndefined();
  });

  it('lists games with member counts per team', async () => {
    const id = await create();
    const listed = (await repo.list()).find((g) => g.id === id);
    expect(listed!.teams.map((t) => t.memberCount)).toEqual([0, 0]);
  });

  it('updates with the locked game passed to decide, and reports a missing game', async () => {
    const id = await create();
    let seen: unknown;
    expect(
      await repo.update(id, (g) => {
        seen = g;
        return { name: 'Renamed', maxSquadSize: 8 };
      }),
    ).toBe(true);
    expect(seen).toMatchObject({ id, fullestTeam: undefined });
    expect(await repo.get(id)).toMatchObject({ name: 'Renamed', maxSquadSize: 8 });
    expect(await repo.update('00000000-0000-0000-0000-000000000000', () => ({}))).toBe(false);
  });

  it('deletes a game and its teams, and reports a missing game', async () => {
    const id = await create();
    expect(await repo.delete(id)).toBe(true);
    expect(await repo.get(id)).toBeUndefined();
    expect(await db.select().from(schema.teams).where(inArray(schema.teams.gameId, [id]))).toEqual([]);
    expect(await repo.delete(id)).toBe(false);
  });
});
