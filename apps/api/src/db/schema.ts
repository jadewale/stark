import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
};

// ---- Better Auth core tables (field names must match Better Auth's model) ----

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  ...timestamps,
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  ...timestamps,
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  ...timestamps,
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ...timestamps,
});

// ---- Football ----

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
    check(
      'games_squad_fits_format',
      sql`${t.maxSquadSize} >= case ${t.format} when 'five_a_side' then 5 else 11 end`,
    ),
    // Plus games_two_hours_apart, an exclusion constraint added by hand in the migration (drizzle can't express it).
  ],
);

export const teams = pgTable(
  'teams',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    gameId: uuid('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** One colour per team, e.g. "#d32f2f" or "red". Unique within a game. */
    jerseyColor: text('jersey_color').notNull(),
    ...timestamps,
  },
  (t) => [unique('teams_game_name').on(t.gameId, t.name), unique('teams_game_jersey').on(t.gameId, t.jerseyColor)],
);

/** A user on a team. The (game, user) key means one team per user per game. */
export const teamMembers = pgTable(
  'team_members',
  {
    gameId: uuid('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] })],
);

export type Game = typeof games.$inferSelect;
export type Team = typeof teams.$inferSelect;
export type TeamMember = typeof teamMembers.$inferSelect;
