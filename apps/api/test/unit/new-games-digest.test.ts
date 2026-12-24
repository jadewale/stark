import { EVENTS } from '@stark/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { chunk, digestWindow, newGamesDigest, runNewGamesDigest } from '../../src/notifications/new-games-digest';
import { verifyUnsubscribeToken } from '../../src/notifications/unsubscribe-token';
import { FakeDigestRepository } from '../helpers/fake-digest-repository';
import { FakeEmailSender } from '../helpers/fake-email-sender';

const HOUR = 60 * 60 * 1000;
const t0 = new Date('2027-03-01T12:00:00.000Z');
const at = (hours: number) => new Date(t0.getTime() + hours * HOUR);

/**
 * Stands in for Inngest's step tools: a finished step is replayed from its JSON on the next attempt,
 * as Inngest does when it retries a run.
 */
class FakeSteps {
  ran: string[] = [];
  private memo = new Map<string, unknown>();
  async run<T>(id: string, fn: () => Promise<T>): Promise<T> {
    if (this.memo.has(id)) return this.memo.get(id) as T;
    this.ran.push(id);
    const result = JSON.parse(JSON.stringify((await fn()) ?? null));
    this.memo.set(id, result);
    return result;
  }
}

function game(name: string, createdAt: Date, startsAt = at(48)) {
  return {
    id: `game-${name}`,
    name,
    format: 'five_a_side' as const,
    startsAt,
    endsAt: new Date(startsAt.getTime() + HOUR),
    maxSquadSize: 7,
    createdAt,
    teams: [
      { name: 'Reds', jerseyColor: 'red', memberCount: 2 },
      { name: 'Blues', jerseyColor: 'blue', memberCount: 7 },
    ],
  };
}

describe('digestWindow', () => {
  it('looks back 3 hours the first time', () => {
    expect(digestWindow(undefined, t0)).toEqual({ start: at(-3), end: t0 });
  });

  it('starts at the last successful run\'s end, however long ago', () => {
    expect(digestWindow(at(-10), t0)).toEqual({ start: at(-10), end: t0 });
    expect(digestWindow(at(-0.5), t0)).toEqual({ start: at(-0.5), end: t0 });
  });
});

describe('chunk', () => {
  it('splits into batches of at most the size, in order', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 100)).toEqual([]);
  });
});

describe('new-games-digest', () => {
  let digests: FakeDigestRepository;
  let email: FakeEmailSender;
  let now: Date;
  const deps = () => ({ digests, email, webUrl: 'https://app.example.test', timeZone: 'UTC', now: () => now });
  const run = (inngestRunId: string, steps = new FakeSteps(), requestedBy: 'admin' | 'cron' = 'cron') =>
    runNewGamesDigest(deps(), { inngestRunId, requestedBy }, steps);

  beforeEach(() => {
    digests = new FakeDigestRepository();
    email = new FakeEmailSender();
    now = t0;
    digests.users = [
      { id: 'u1', email: 'ada@example.test', name: 'Ada Lovelace' },
      { id: 'u2', email: 'alan@example.test', name: 'Alan Turing' },
      { id: 'u3', email: 'grace@example.test', name: 'Grace Hopper', newGamesEmail: false },
    ];
  });

  it('runs one at a time, every 3 hours and on the digest-requested event', () => {
    expect(newGamesDigest.opts.concurrency).toEqual({ limit: 1 });
    expect(newGamesDigest.opts.triggers).toEqual([{ cron: 'TZ=UTC 0 */3 * * *' }, expect.objectContaining({ event: EVENTS.digestRequested })]);
  });

  it('skips sending, and records the run as skipped, when no games were added', async () => {
    digests.games = [game('Old', at(-5))];
    const steps = new FakeSteps();

    await expect(run('inngest-1', steps)).resolves.toEqual({ status: 'skipped', runId: 'run-1', gamesCount: 0, recipients: 0 });

    expect(email.delivered).toEqual([]);
    expect(steps.ran).toEqual(['open-run', 'find-new-games', 'finish-skipped']);
    expect(digests.runs[0]).toMatchObject({ status: 'skipped', windowStart: at(-3), windowEnd: t0 });
  });

  it('emails each subscribed user once, listing the new games that have not started', async () => {
    digests.games = [game('Tonight', at(-1), at(6)), game('Started', at(-2), at(-0.5)), game('Too old', at(-4))];

    await expect(run('inngest-1', undefined, 'admin')).resolves.toEqual({ status: 'sent', runId: 'run-1', gamesCount: 1, recipients: 2 });

    expect(email.delivered.map((m) => m.to)).toEqual(['ada@example.test', 'alan@example.test']);
    expect(email.keys).toEqual(['new-games-digest/run-1/batch-0']);
    const [ada] = email.delivered;
    expect(ada.subject).toBe('A new game on Stark');
    expect(ada.html).toContain('Hi Ada,');
    expect(ada.html).toContain('Tonight');
    expect(ada.html).not.toContain('Started');
    expect(ada.html).not.toContain('Too old');
    expect(digests.runs[0]).toMatchObject({ requestedBy: 'admin', status: 'sent', gamesCount: 1, recipients: 2 });
  });

  it('gives each user their own unsubscribe link', async () => {
    digests.games = [game('Tonight', at(-1))];
    await run('inngest-1');

    const tokens = email.delivered.map((m) => {
      const url = new URL(m.html.match(/href="([^"]*unsubscribe[^"]*)"/)![1].replace(/&amp;/g, '&'));
      expect(url.origin + url.pathname).toBe('https://app.example.test/api/notifications/unsubscribe');
      return verifyUnsubscribeToken(url.searchParams.get('token'));
    });
    expect(tokens).toEqual(['u1', 'u2']);
  });

  it('sends in batches of 100, one step and one idempotency key per batch', async () => {
    digests.games = [game('Tonight', at(-1))];
    digests.users = Array.from({ length: 250 }, (_, i) => ({ id: `u${i}`, email: `p${i}@example.test`, name: `P${i}` }));
    const steps = new FakeSteps();

    await run('inngest-1', steps);

    expect(steps.ran.filter((id) => id.startsWith('send-batch'))).toEqual(['send-batch-0', 'send-batch-1', 'send-batch-2']);
    expect(email.keys).toEqual(['new-games-digest/run-1/batch-0', 'new-games-digest/run-1/batch-1', 'new-games-digest/run-1/batch-2']);
    expect(new Set(email.delivered.map((m) => m.to)).size).toBe(250);
    expect(email.delivered).toHaveLength(250);
  });

  it('never double-sends when Inngest retries a failed batch', async () => {
    digests.games = [game('Tonight', at(-1))];
    digests.users = Array.from({ length: 150 }, (_, i) => ({ id: `u${i}`, email: `p${i}@example.test`, name: `P${i}` }));
    const steps = new FakeSteps();
    let calls = 0;
    const sendBatch = email.sendBatch.bind(email);
    email.sendBatch = async (messages, opts) => {
      // The second batch is delivered, but the response is lost: the step fails after the send.
      const result = await sendBatch(messages, opts);
      if (++calls === 2) throw new Error('timeout');
      return result;
    };

    await expect(run('inngest-1', steps)).rejects.toThrow('timeout');
    await run('inngest-1', steps);

    expect(email.delivered).toHaveLength(150);
    expect(digests.runs).toHaveLength(1);
    expect(digests.runs[0]).toMatchObject({ status: 'sent', recipients: 150 });
  });

  it('starts the next run where the last one ended, so a manual run is not repeated by the cron', async () => {
    digests.games = [game('First', at(-1))];
    await run('manual', undefined, 'admin');
    expect(email.delivered).toHaveLength(2);

    now = at(1);
    await expect(run('cron-1')).resolves.toMatchObject({ status: 'skipped' });
    expect(email.delivered).toHaveLength(2);

    digests.games.push(game('Second', at(1.5)));
    now = at(4);
    await run('cron-2');
    expect(email.delivered).toHaveLength(4);
    expect(email.delivered[3].html).toContain('Second');
    expect(email.delivered[3].html).not.toContain('First');
    expect(digests.runs.map((r) => [r.windowStart, r.windowEnd])).toEqual([
      [at(-3), t0],
      [t0, at(1)],
      [at(1), at(4)],
    ]);
  });

  it('covers a failed run\'s window again in the next run', async () => {
    await run('ok');
    digests.games = [game('Tonight', at(1))];
    now = at(3);
    email.failNext = new Error('resend down');
    await expect(run('failed')).rejects.toThrow('resend down');
    await digests.failRun('failed');

    now = at(6);
    await run('next');
    expect(email.delivered).toHaveLength(2);
    expect(digests.runs.map((r) => r.status)).toEqual(['skipped', 'failed', 'sent']);
    expect(digests.runs[2].windowStart).toEqual(t0);
  });
});
