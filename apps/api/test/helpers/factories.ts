// Inserts test rows with sensible defaults. Pass a transaction from withRollback, or db plus cleanup.
import { randomUUID } from 'node:crypto';
import type { GameFormat } from '@stark/shared';
import { schema } from '../../src/db';
import type { Executor } from './db';

const HOUR = 60 * 60 * 1000;

/**
 * A start time far in the future that no other test (or leftover row) is likely to use, since
 * games_two_hours_apart applies across the whole games table. Offsets from it stay in a 10h block.
 */
export function freeSlot(): Date {
  const base = Date.UTC(2200, 0, 1);
  return new Date(base + Math.floor(Math.random() * 1_000_000) * 10 * HOUR);
}

export function hoursAfter(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * HOUR);
}

export async function insertUser(ex: Executor, overrides: Partial<typeof schema.user.$inferInsert> = {}) {
  const id = randomUUID();
  const [row] = await ex
    .insert(schema.user)
    .values({ name: 'Test Player', email: `player-${id}@example.test`, ...overrides })
    .returning();
  return row;
}

export async function insertGame(ex: Executor, overrides: Partial<typeof schema.games.$inferInsert> = {}) {
  const startsAt = overrides.startsAt ?? freeSlot();
  const format: GameFormat = overrides.format ?? 'five_a_side';
  const [row] = await ex
    .insert(schema.games)
    .values({
      name: 'Test game',
      format,
      maxSquadSize: format === 'five_a_side' ? 7 : 16,
      endsAt: hoursAfter(startsAt, 1),
      ...overrides,
      startsAt,
    })
    .returning();
  return row;
}

export async function insertTeam(ex: Executor, gameId: string, overrides: Partial<typeof schema.teams.$inferInsert> = {}) {
  const [row] = await ex
    .insert(schema.teams)
    .values({ name: `Team ${randomUUID().slice(0, 8)}`, jerseyColor: `#${randomUUID().slice(0, 6)}`, gameId, ...overrides })
    .returning();
  return row;
}

export async function insertMember(ex: Executor, member: { gameId: string; teamId: string; userId: string }) {
  const [row] = await ex.insert(schema.teamMembers).values(member).returning();
  return row;
}

/** A user, a game and two teams: the usual starting point. */
export async function insertGameWithTeams(ex: Executor, game: Partial<typeof schema.games.$inferInsert> = {}) {
  const user = await insertUser(ex);
  const created = await insertGame(ex, game);
  const teams = [
    await insertTeam(ex, created.id, { name: 'Reds', jerseyColor: 'red' }),
    await insertTeam(ex, created.id, { name: 'Blues', jerseyColor: 'blue' }),
  ];
  return { user, game: created, teams };
}
