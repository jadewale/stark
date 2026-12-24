// The database is the final guard for the booking rules. Every test rolls back.
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '../../src/db';
import { expectConstraint, withRollback } from '../helpers/db';
import { freeSlot, hoursAfter, insertGame, insertGameWithTeams, insertMember, insertTeam, insertUser } from '../helpers/factories';

describe('database rules', () => {
  describe('games_two_hours_apart', () => {
    it('rejects a game starting 1.5h after another', () =>
      withRollback(async (tx) => {
        const first = await insertGame(tx, { startsAt: freeSlot() });
        await expectConstraint(insertGame(tx, { startsAt: hoursAfter(first.startsAt, 1.5) }), 'games_two_hours_apart');
      }));

    it('allows a game starting exactly 2h after another', () =>
      withRollback(async (tx) => {
        const first = await insertGame(tx, { startsAt: freeSlot() });
        const second = await insertGame(tx, { startsAt: hoursAfter(first.startsAt, 2) });
        expect(second.startsAt).toEqual(hoursAfter(first.startsAt, 2));
      }));
  });

  it('rejects an 11-a-side game with a squad of 9 (games_squad_fits_format)', () =>
    withRollback(async (tx) => {
      await expectConstraint(insertGame(tx, { format: 'eleven_a_side', maxSquadSize: 9 }), 'games_squad_fits_format');
    }));

  it('rejects a duplicate jersey colour in one game (teams_game_jersey)', () =>
    withRollback(async (tx) => {
      const game = await insertGame(tx);
      await insertTeam(tx, game.id, { name: 'Reds', jerseyColor: 'red' });
      await expectConstraint(insertTeam(tx, game.id, { name: 'Other reds', jerseyColor: 'red' }), 'teams_game_jersey');
    }));

  it('rejects a second team for the same user in one game (team_members_game_user)', () =>
    withRollback(async (tx) => {
      const { user, game, teams } = await insertGameWithTeams(tx);
      await insertMember(tx, { gameId: game.id, teamId: teams[0].id, userId: user.id });
      await expectConstraint(
        insertMember(tx, { gameId: game.id, teamId: teams[1].id, userId: user.id }),
        'team_members_game_user',
      );
    }));

  it('leaves nothing behind after a rollback', async () => {
    let email = '';
    await withRollback(async (tx) => {
      email = (await insertUser(tx)).email;
    });
    expect(await db.select().from(schema.user).where(eq(schema.user.email, email))).toEqual([]);
  });
});
