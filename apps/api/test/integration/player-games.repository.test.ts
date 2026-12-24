// DrizzlePlayerGamesRepository opens its own transactions, so these tests can't use withRollback.
// Each test registers what it creates and afterEach deletes it (games cascade teams and members).
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { db, schema } from '../../src/db';
import { DrizzlePlayerGamesRepository } from '../../src/games/player-games.repository';
import { insertGame, insertGameWithTeams, insertMember, insertTeam, insertUser } from '../helpers/factories';

const repo = new DrizzlePlayerGamesRepository();
const created = { games: [] as string[], users: [] as string[] };

async function user() {
  const row = await insertUser(db);
  created.users.push(row.id);
  return row;
}

async function gameWithTeams(game: Parameters<typeof insertGameWithTeams>[1] = {}) {
  const result = await insertGameWithTeams(db, game);
  created.games.push(result.game.id);
  created.users.push(result.user.id);
  return result;
}

/** Fills a team with `n` new users. */
async function fill(gameId: string, teamId: string, n: number) {
  for (let i = 0; i < n; i++) await insertMember(db, { gameId, teamId, userId: (await user()).id });
}

/** A start time in the 1990s, on a 10h grid so it rarely clashes with another test's past game. */
const pastSlot = () => new Date(Date.UTC(1990, 0, 1) + Math.floor(Math.random() * 8_000) * 10 * 3600_000);

const memberCount = async (teamId: string) =>
  (await db.select().from(schema.teamMembers).where(inArray(schema.teamMembers.teamId, [teamId]))).length;

afterEach(async () => {
  if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users));
  created.games = [];
  created.users = [];
});

describe('DrizzlePlayerGamesRepository', () => {
  describe('listUpcoming', () => {
    it('shows each team with its fill, sorted by name, and the user team', async () => {
      const { user: me, game, teams } = await gameWithTeams();
      const [reds, blues] = teams;
      await insertMember(db, { gameId: game.id, teamId: reds.id, userId: me.id });
      await fill(game.id, blues.id, 2);

      const view = (await repo.listUpcoming(me.id)).find((g) => g.id === game.id);
      expect(view).toEqual({
        id: game.id,
        name: game.name,
        format: game.format,
        maxSquadSize: game.maxSquadSize,
        startsAt: game.startsAt.toISOString(),
        endsAt: game.endsAt.toISOString(),
        teams: [
          { id: blues.id, name: 'Blues', jerseyColor: 'blue', memberCount: 2, members: [expect.any(Object), expect.any(Object)] },
          { id: reds.id, name: 'Reds', jerseyColor: 'red', memberCount: 1, members: [{ id: me.id, name: me.name, image: null }] },
        ],
        myTeamId: reds.id,
      });
    });

    it("lists each team's members with their pictures, in the order they joined", async () => {
      const { user: me, game, teams } = await gameWithTeams();
      const [reds] = teams;
      const first = await insertUser(db, { name: 'First', image: 'https://example.test/first.png' });
      const second = await insertUser(db, { name: 'Second' });
      created.users.push(first.id, second.id);
      await insertMember(db, { gameId: game.id, teamId: reds.id, userId: first.id });
      await insertMember(db, { gameId: game.id, teamId: reds.id, userId: second.id });

      const view = (await repo.listUpcoming(me.id)).find((g) => g.id === game.id)!;
      expect(view.teams.find((t) => t.id === reds.id)!.members).toEqual([
        { id: first.id, name: 'First', image: 'https://example.test/first.png' },
        { id: second.id, name: 'Second', image: null },
      ]);
    });

    it('leaves out games that have started', async () => {
      const startsAt = pastSlot();
      const { user: me, game } = await gameWithTeams({ startsAt });
      expect((await repo.listUpcoming(me.id)).some((g) => g.id === game.id)).toBe(false);
    });
  });

  describe('join', () => {
    it('adds the user to the team', async () => {
      const { user: me, game, teams } = await gameWithTeams();
      await expect(repo.join(me.id, game.id, teams[0].id)).resolves.toBe('joined');
      expect(await memberCount(teams[0].id)).toBe(1);
    });

    it('refuses a second team in the same game', async () => {
      const { user: me, game, teams } = await gameWithTeams();
      await repo.join(me.id, game.id, teams[0].id);
      await expect(repo.join(me.id, game.id, teams[1].id)).resolves.toBe('already_on_team');
      expect(await memberCount(teams[1].id)).toBe(0);
    });

    it('reports joined again for the team the user is already on, without a second row', async () => {
      const { user: me, game, teams } = await gameWithTeams();
      await repo.join(me.id, game.id, teams[0].id);
      await expect(repo.join(me.id, game.id, teams[0].id)).resolves.toBe('joined');
      expect(await memberCount(teams[0].id)).toBe(1);
    });

    it('refuses a full team', async () => {
      const { user: me, game, teams } = await gameWithTeams({ maxSquadSize: 5 });
      await fill(game.id, teams[0].id, 5);
      await expect(repo.join(me.id, game.id, teams[0].id)).resolves.toBe('team_full');
    });

    it('refuses a game that has started', async () => {
      const startsAt = pastSlot();
      const { user: me, game, teams } = await gameWithTeams({ startsAt });
      await expect(repo.join(me.id, game.id, teams[0].id)).resolves.toBe('game_started');
    });

    it('refuses a team from another game', async () => {
      const { user: me, game } = await gameWithTeams();
      const other = await insertGame(db);
      created.games.push(other.id);
      const elsewhere = await insertTeam(db, other.id);
      await expect(repo.join(me.id, game.id, elsewhere.id)).resolves.toBe('team_not_found');
    });

    it('gives the last spot to exactly one of five players joining at once', async () => {
      const { game, teams } = await gameWithTeams({ maxSquadSize: 5 });
      await fill(game.id, teams[0].id, 4);
      const racers = await Promise.all(Array.from({ length: 5 }, user));

      const outcomes = await Promise.all(racers.map((r) => repo.join(r.id, game.id, teams[0].id)));
      expect(outcomes.sort()).toEqual(['joined', 'team_full', 'team_full', 'team_full', 'team_full']);
      expect(await memberCount(teams[0].id)).toBe(5);
    });
  });

  describe('leave', () => {
    it('removes the user and is a no-op the second time', async () => {
      const { user: me, game, teams } = await gameWithTeams();
      await repo.join(me.id, game.id, teams[0].id);
      await repo.leave(me.id, game.id);
      await repo.leave(me.id, game.id);
      expect(await memberCount(teams[0].id)).toBe(0);
    });
  });
});
