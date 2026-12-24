import { DIGEST_RUN_STATUSES, DIGEST_TRIGGERS } from '@stark/shared';
import { integer, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { baseColumns } from './columns';

export const digestRunStatus = pgEnum('digest_run_status', DIGEST_RUN_STATUSES);
export const digestTrigger = pgEnum('digest_trigger', DIGEST_TRIGGERS);

/**
 * One row per new-games digest run. A run covers games created after window_start, up to and
 * including window_end; the next run starts at the last sent or skipped run's window_end.
 */
export const digestRuns = pgTable('digest_runs', {
  ...baseColumns,
  /** The Inngest run that owns this row, so a retried first step finds its row instead of adding one. */
  inngestRunId: text('inngest_run_id').notNull().unique(),
  requestedBy: digestTrigger('requested_by').notNull(),
  status: digestRunStatus('status').notNull().default('running'),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  windowEnd: timestamp('window_end', { withTimezone: true }).notNull(),
  gamesCount: integer('games_count').notNull().default(0),
  recipients: integer('recipients').notNull().default(0),
});

export type DigestRun = typeof digestRuns.$inferSelect;
