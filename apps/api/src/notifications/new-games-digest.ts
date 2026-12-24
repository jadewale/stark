import { DIGEST_INTERVAL_HOURS, type DigestTrigger, EVENTS, type EventPayloads } from '@stark/shared';
import { cron, eventType, staticSchema } from 'inngest';
import { config } from '../config';
import { BATCH_LIMIT, emailSender, type EmailSender } from '../email';
import { inngest } from '../inngest/client';
import type { DigestGame, DigestRecipient, DigestRepository, DigestWindow } from './digest.repository';
import { newGamesEmailHtml, newGamesEmailSubject } from './new-games-email.html';
import { signUnsubscribeToken } from './unsubscribe-token';

export type DigestDeps = {
  digests: DigestRepository;
  email: EmailSender;
  webUrl: string;
  timeZone: string;
  now?: () => Date;
};

/**
 * The part of Inngest's `step` this uses, so tests can run it without Inngest. Every step returns
 * plain JSON (strings and numbers), because Inngest replays a finished step from its JSON.
 */
export type Steps = { run<T>(id: string, fn: () => Promise<T>): Promise<T> };

export type DigestResult =
  | { status: 'skipped'; runId: string; gamesCount: 0; recipients: 0 }
  | { status: 'sent'; runId: string; gamesCount: number; recipients: number };

const INTERVAL_MS = DIGEST_INTERVAL_HOURS * 60 * 60 * 1000;

/** From the last successful run's end (or one interval back, the first time) up to now. */
export function digestWindow(lastEnd: Date | undefined, now: Date): DigestWindow {
  return { start: lastEnd ?? new Date(now.getTime() - INTERVAL_MS), end: now };
}

/** Splits into consecutive chunks of at most `size`. */
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

type GameJson = Omit<DigestGame, 'startsAt' | 'endsAt'> & { startsAt: string; endsAt: string };
const toJson = (g: DigestGame): GameJson => ({ ...g, startsAt: g.startsAt.toISOString(), endsAt: g.endsAt.toISOString() });
const fromJson = (g: GameJson): DigestGame => ({ ...g, startsAt: new Date(g.startsAt), endsAt: new Date(g.endsAt) });

export function digestEmail(recipient: DigestRecipient, games: DigestGame[], { webUrl, timeZone }: Pick<DigestDeps, 'webUrl' | 'timeZone'>) {
  const unsubscribeUrl = `${webUrl}/api/notifications/unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(recipient.id))}`;
  return {
    to: recipient.email,
    subject: newGamesEmailSubject(games.length),
    html: newGamesEmailHtml({
      firstName: recipient.name.trim().split(/\s+/)[0] || 'there',
      games,
      gamesUrl: `${webUrl}/games`,
      unsubscribeUrl,
      timeZone,
    }),
  };
}

/**
 * One digest run: open a row for the window, find the games created in it that haven't started,
 * and email every subscribed user, one Resend batch per step. Skips sending when there are no games.
 *
 * Retries never double-send: the recipients list is fixed by its step, so batch N always holds the
 * same users, and its idempotency key (`new-games-digest/<runId>/batch-<N>`) makes Resend drop a resend.
 */
export async function runNewGamesDigest(
  deps: DigestDeps,
  run: { inngestRunId: string; requestedBy: DigestTrigger },
  step: Steps,
): Promise<DigestResult> {
  const { digests, email } = deps;
  const now = deps.now ?? (() => new Date());

  const opened = await step.run('open-run', async () => {
    const window = digestWindow(await digests.lastSuccessfulWindowEnd(), now());
    const row = await digests.openRun({ ...run, window });
    return { runId: row.id, start: row.windowStart.toISOString(), end: row.windowEnd.toISOString() };
  });
  const { runId } = opened;
  const window = { start: new Date(opened.start), end: new Date(opened.end) };

  const games = (await step.run('find-new-games', async () => (await digests.newGames(window)).map(toJson))).map(fromJson);
  if (!games.length) {
    await step.run('finish-skipped', () => digests.finishRun(runId, { status: 'skipped', gamesCount: 0, recipients: 0 }));
    return { status: 'skipped', runId, gamesCount: 0, recipients: 0 };
  }

  const recipients = await step.run('find-recipients', () => digests.recipients());
  const batches = chunk(recipients, BATCH_LIMIT);
  for (const [i, batch] of batches.entries()) {
    await step.run(`send-batch-${i}`, () =>
      email.sendBatch(
        batch.map((r) => digestEmail(r, games, deps)),
        { idempotencyKey: `new-games-digest/${runId}/batch-${i}` },
      ),
    );
  }

  const outcome = { status: 'sent' as const, gamesCount: games.length, recipients: recipients.length };
  await step.run('finish-sent', () => digests.finishRun(runId, outcome));
  return { runId, ...outcome };
}

let digestRepository: DigestRepository | undefined;

/**
 * Inngest functions are plain module values, created before Nest boots, so NotificationsModule hands
 * this one its Nest-built repository at startup.
 */
export function provideDigestRepository(repo: DigestRepository) {
  digestRepository = repo;
}

function repository() {
  if (!digestRepository) throw new Error('new-games-digest ran before NotificationsModule provided its repository');
  return digestRepository;
}

const digestRequested = eventType(EVENTS.digestRequested, {
  schema: staticSchema<EventPayloads[typeof EVENTS.digestRequested]>(),
});

/** Every 3 hours on the hour, in the app's time zone. */
export const DIGEST_CRON = `TZ=${config.timeZone} 0 */${DIGEST_INTERVAL_HOURS} * * *`;

/**
 * Concurrency 1: runs never overlap, so each one's window starts where the previous one ended and a
 * manual run between two cron runs never repeats a game. A run that exhausts its retries is marked failed,
 * and the next run covers its window again.
 */
export const newGamesDigest = inngest.createFunction(
  {
    id: 'new-games-digest',
    triggers: [cron(DIGEST_CRON), digestRequested],
    concurrency: { limit: 1 },
    onFailure: async ({ event, step }) => {
      await step.run('mark-failed', () => repository().failRun(event.data.run_id));
    },
  },
  async ({ event, runId, step }) => {
    const requestedBy = event.name === EVENTS.digestRequested ? event.data.requestedBy : 'cron';
    return runNewGamesDigest(
      { digests: repository(), email: emailSender, webUrl: config.webUrl, timeZone: config.timeZone },
      { inngestRunId: runId, requestedBy },
      // Inngest types a step's result as its JSON round-trip. Every step here returns JSON already, so that is T.
      { run: (id, fn) => step.run(id, fn) as Promise<never> },
    );
  },
);
