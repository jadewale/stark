import type { DigestTrigger } from './events';

/**
 * A digest run's lifecycle. `running` until it ends; `sent` and `skipped` (no new games) are the
 * successful ends, and the next run's window starts where the last of them stopped.
 */
export const DIGEST_RUN_STATUSES = ['running', 'sent', 'skipped', 'failed'] as const;
export type DigestRunStatus = (typeof DIGEST_RUN_STATUSES)[number];

/** How far back the very first digest looks, and how often the cron runs. */
export const DIGEST_INTERVAL_HOURS = 3;

/** GET /api/admin/notifications/digest-runs, one entry per run, newest first. */
export type DigestRunResponse = {
  id: string;
  requestedBy: DigestTrigger;
  status: DigestRunStatus;
  /** Covers games created after windowStart, up to and including windowEnd. */
  windowStart: string;
  windowEnd: string;
  gamesCount: number;
  recipients: number;
  createdAt: string;
  updatedAt: string;
};

/** POST /api/admin/notifications/new-games: the queued event. */
export type DigestRequestedResponse = { eventId: string };
