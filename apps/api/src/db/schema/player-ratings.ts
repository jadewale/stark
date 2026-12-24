import { sql } from 'drizzle-orm';
import { check, index, pgTable, smallint, text, unique, uuid, varchar } from 'drizzle-orm/pg-core';
import { RATING_NOTE_MAX_LENGTH, STAR_MAX, STAR_MIN } from '@stark/shared';
import { user } from './auth';
import { baseColumns } from './columns';

/**
 * One rater's stars for one attribute of one player. Players rate themselves too (rater = subject).
 * attribute_key is a key from @stark/shared ATTRIBUTE_CATEGORIES, checked by the API.
 */
export const playerRatings = pgTable(
  'player_ratings',
  {
    ...baseColumns,
    raterId: uuid('rater_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    attributeKey: text('attribute_key').notNull(),
    stars: smallint('stars').notNull(),
    note: varchar('note', { length: RATING_NOTE_MAX_LENGTH }),
  },
  (t) => [
    unique('player_ratings_rater_subject_attribute').on(t.raterId, t.subjectId, t.attributeKey),
    index('player_ratings_subject_attribute').on(t.subjectId, t.attributeKey),
    check('player_ratings_stars_range', sql`${t.stars} between ${sql.raw(String(STAR_MIN))} and ${sql.raw(String(STAR_MAX))}`),
  ],
);

export type PlayerRating = typeof playerRatings.$inferSelect;
