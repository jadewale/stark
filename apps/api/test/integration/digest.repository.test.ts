// The digest repositories use the shared db, not a transaction, so these tests delete what they create.
// digest_runs is table-wide, so windows sit far from now and from each other (random far-future hours),
// and the latest-run test starts after whatever the table already holds.
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { db, schema } from '../../src/db';
import { DrizzleDigestRepository } from '../../src/notifications/digest.repository';
import { DrizzleNotificationPreferencesRepository } from '../../src/notifications/notification-preferences.repository';
import { freeSlot, hoursAfter, insertGame, insertMember, insertTeam, insertUser } from '../helpers/factories';

const digests = new DrizzleDigestRepository();
const preferences = new DrizzleNotificationPreferencesRepository();
const created = { games: [] as string[], users: [] as string[], runs: [] as string[] };

afterEach(async () => {
  if (created.runs.length) await db.delete(schema.digestRuns).where(inArray(schema.digestRuns.inngestRunId, created.runs.splice(0)));
  if (created.games.length) await db.delete(schema.games).where(inArray(schema.games.id, created.games.splice(0)));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users.splice(0)));
});

/** A 3-hour window in a random far-future hour, so parallel runs of this suite don't overlap. */
function farWindow() {
  const start = new Date(Date.UTC(2400, 0, 1) + Math.floor(Math.random() * 1_000_000) * 60 * 60 * 1000);
  return { start, end: hoursAfter(start, 3) };
}

async function openRun(window = farWindow(), requestedBy: 'admin' | 'cron' = 'cron') {
  const inngestRunId = `test-${randomUUID()}`;
  created.runs.push(inngestRunId);
  return digests.openRun({ inngestRunId, requestedBy, window });
}

async function user(name = 'Digest Reader') {
  const row = await insertUser(db, { name });
  created.users.push(row.id);
  return row;
}

describe('DrizzleDigestRepository runs', () => {
  it('opens a running run, and returns the same row when the same Inngest run opens it again', async () => {
    const window = farWindow();
    const run = await openRun(window, 'admin');
    expect(run).toMatchObject({ requestedBy: 'admin', status: 'running', windowStart: window.start, windowEnd: window.end, gamesCount: 0, recipients: 0 });

    const again = await digests.openRun({ inngestRunId: run.inngestRunId, requestedBy: 'admin', window: farWindow() });
    expect(again.id).toBe(run.id);
    expect(again.windowStart).toEqual(window.start);
  });

  it('takes the next window start from the latest sent or skipped run, ignoring running and failed ones', async () => {
    // Start after whatever the table already holds, so this run is the latest.
    const latest = (await digests.lastSuccessfulWindowEnd()) ?? new Date();
    const sent = await openRun({ start: hoursAfter(latest, 1), end: hoursAfter(latest, 4) });
    await digests.finishRun(sent.id, { status: 'sent', gamesCount: 2, recipients: 5 });
    expect(await digests.lastSuccessfulWindowEnd()).toEqual(sent.windowEnd);

    const later = { start: sent.windowEnd, end: hoursAfter(sent.windowEnd, 3) };
    const failed = await openRun(later);
    await digests.failRun(failed.inngestRunId);
    await openRun({ start: later.end, end: hoursAfter(later.end, 3) });
    expect(await digests.lastSuccessfulWindowEnd()).toEqual(sent.windowEnd);

    const skipped = await openRun(later);
    await digests.finishRun(skipped.id, { status: 'skipped', gamesCount: 0, recipients: 0 });
    expect(await digests.lastSuccessfulWindowEnd()).toEqual(later.end);
  });

  it('marks only a running run failed', async () => {
    const run = await openRun();
    await digests.finishRun(run.id, { status: 'sent', gamesCount: 1, recipients: 1 });
    await digests.failRun(run.inngestRunId);
    const [row] = await db.select().from(schema.digestRuns).where(inArray(schema.digestRuns.id, [run.id]));
    expect(row).toMatchObject({ status: 'sent', gamesCount: 1, recipients: 1 });
  });

  it('lists runs newest first', async () => {
    const first = await openRun();
    const second = await openRun();
    const ids = (await digests.listRuns(100)).map((r) => r.id);
    expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
    expect(await digests.listRuns(1)).toHaveLength(1);
  });
});

describe('DrizzleDigestRepository.newGames', () => {
  it('returns games created in the window that start after it, soonest first, with team fill counts', async () => {
    // A random past window, so its already-started game can't clash with another test's slot.
    const start = new Date(Date.UTC(1990, 0, 1) + Math.floor(Math.random() * 100_000) * 10 * 60 * 60 * 1000);
    const window = { start, end: hoursAfter(start, 3) };
    const slot = freeSlot();
    const insert = async (name: string, createdAt: Date, startsAt: Date) => {
      const game = await insertGame(db, { name, createdAt, startsAt, endsAt: hoursAfter(startsAt, 1) });
      created.games.push(game.id);
      return game;
    };
    const later = await insert('Later', hoursAfter(window.start, 1), hoursAfter(slot, 4));
    const sooner = await insert('Sooner', window.end, slot);
    await insert('Created at the window start', window.start, hoursAfter(slot, 8));
    await insert('Created after the window', hoursAfter(window.end, 0.01), hoursAfter(slot, -4));
    await insert('Already started', hoursAfter(window.start, 1), hoursAfter(window.start, 2));

    const reds = await insertTeam(db, sooner.id, { name: 'Reds', jerseyColor: 'red' });
    await insertTeam(db, sooner.id, { name: 'Blues', jerseyColor: 'blue' });
    await insertMember(db, { gameId: sooner.id, teamId: reds.id, userId: (await user()).id });

    const games = await digests.newGames(window);
    expect(games.map((g) => g.name)).toEqual(['Sooner', 'Later']);
    expect(games[0]).toMatchObject({ id: sooner.id, format: 'five_a_side', maxSquadSize: 7, startsAt: slot });
    expect(games[0].teams).toEqual(
      expect.arrayContaining([
        { name: 'Reds', jerseyColor: 'red', memberCount: 1 },
        { name: 'Blues', jerseyColor: 'blue', memberCount: 0 },
      ]),
    );
    expect(games[1]).toMatchObject({ id: later.id, teams: [] });
  });
});

describe('recipients and preferences', () => {
  it('includes users with no preference or new-games email on, and leaves out those who turned it off', async () => {
    const [noPreference, optedIn, optedOut] = [await user('No pref'), await user('Opted in'), await user('Opted out')];
    await preferences.setNewGamesEmail(optedIn.id, true);
    await preferences.setNewGamesEmail(optedOut.id, false);

    const ids = (await digests.recipients()).map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([noPreference.id, optedIn.id]));
    expect(ids).not.toContain(optedOut.id);
    const ada = (await digests.recipients()).find((r) => r.id === noPreference.id);
    expect(ada).toEqual({ id: noPreference.id, email: noPreference.email, name: 'No pref' });
  });

  it('updates an existing preference in place, and re-subscribes', async () => {
    const u = await user();
    await expect(preferences.setNewGamesEmail(u.id, false)).resolves.toBe(true);
    await expect(preferences.setNewGamesEmail(u.id, false)).resolves.toBe(true);
    let rows = await db.select().from(schema.notificationPreferences).where(inArray(schema.notificationPreferences.userId, [u.id]));
    expect(rows).toEqual([expect.objectContaining({ newGamesEmail: false })]);

    await preferences.setNewGamesEmail(u.id, true);
    rows = await db.select().from(schema.notificationPreferences).where(inArray(schema.notificationPreferences.userId, [u.id]));
    expect(rows).toEqual([expect.objectContaining({ newGamesEmail: true })]);
  });

  it('returns false for a user that does not exist', async () => {
    await expect(preferences.setNewGamesEmail(randomUUID(), false)).resolves.toBe(false);
  });

  it('deletes the preference with its user', async () => {
    const u = await user();
    await preferences.setNewGamesEmail(u.id, false);
    await db.delete(schema.user).where(inArray(schema.user.id, [u.id]));
    const rows = await db.select().from(schema.notificationPreferences).where(inArray(schema.notificationPreferences.userId, [u.id]));
    expect(rows).toEqual([]);
  });
});
