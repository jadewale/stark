import { sql } from 'drizzle-orm';
import { check, integer, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { timestamps } from './columns';

/** 5-a-side or 11-a-side. Players per side comes from the format (see @stark/shared GAME_FORMATS). */
export const gameFormat = pgEnum('game_format', ['five_a_side', 'eleven_a_side']);

export const games = pgTable(
  'games',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    format: gameFormat('format').notNull(),
    /** Players allowed on a team's squad, starters plus subs. At least the players per side. */
    maxSquadSize: integer('max_squad_size').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [
    check('games_slot_order', sql`${t.endsAt} > ${t.startsAt}`),
    check('games_squad_fits_format', sql`${t.maxSquadSize} >= case ${t.format} when 'five_a_side' then 5 else 11 end`),
    // Plus games_two_hours_apart, an exclusion constraint added by hand in drizzle/0000_init.sql (drizzle can't express it).
  ],
);

export type Game = typeof games.$inferSelect;
