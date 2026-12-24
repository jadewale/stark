// The digest's HTTP surface. The run itself is Inngest's (unit-tested in new-games-digest, and live via
// test/live/new-games-digest.mjs), so sendEvent is mocked: the admin endpoint only has to queue the event.
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { EVENTS } from '@stark/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_KEY_HEADER } from '../../src/auth/guards';
import { db, schema } from '../../src/db';
import { sendEvent } from '../../src/inngest/client';
import { DrizzleDigestRepository } from '../../src/notifications/digest.repository';
import { signUnsubscribeToken } from '../../src/notifications/unsubscribe-token';
import { insertUser } from '../helpers/factories';
import { createTestApp } from '../helpers/test-app';

vi.mock('../../src/inngest/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/inngest/client')>()),
  sendEvent: vi.fn(),
}));

let t: Awaited<ReturnType<typeof createTestApp>>;
const key = () => ({ [ADMIN_KEY_HEADER]: process.env.ADMIN_API_KEY! });
const created = { users: [] as string[], runs: [] as string[] };

beforeAll(async () => {
  t = await createTestApp();
});
beforeEach(() => {
  vi.mocked(sendEvent).mockReset();
});
afterEach(async () => {
  if (created.runs.length) await db.delete(schema.digestRuns).where(inArray(schema.digestRuns.inngestRunId, created.runs.splice(0)));
  if (created.users.length) await db.delete(schema.user).where(inArray(schema.user.id, created.users.splice(0)));
});
afterAll(() => t.app.close());

describe('POST /api/admin/notifications/new-games', () => {
  it('401s without the admin key, and sends nothing', async () => {
    await t.http.post('/api/admin/notifications/new-games').expect(401);
    await t.http.post('/api/admin/notifications/new-games').set(ADMIN_KEY_HEADER, 'wrong').expect(401);
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it('queues a digest run as the admin and returns 202 with the event id', async () => {
    vi.mocked(sendEvent).mockResolvedValue({ ids: ['01JTESTEVENT'] });
    const res = await t.http.post('/api/admin/notifications/new-games').set(key()).expect(202);
    expect(res.body).toEqual({ eventId: '01JTESTEVENT' });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.digestRequested, { requestedBy: 'admin' });
  });
});

describe('GET /api/admin/notifications/digest-runs', () => {
  it('401s without the admin key', async () => {
    await t.http.get('/api/admin/notifications/digest-runs').expect(401);
  });

  it('lists recent runs, newest first', async () => {
    const inngestRunId = `e2e-${randomUUID()}`;
    created.runs.push(inngestRunId);
    const window = { start: new Date('2027-01-01T09:00:00.000Z'), end: new Date('2027-01-01T12:00:00.000Z') };
    const run = await new DrizzleDigestRepository().openRun({ inngestRunId, requestedBy: 'cron', window });

    const res = await t.http.get('/api/admin/notifications/digest-runs').query({ limit: 100 }).set(key()).expect(200);
    expect(res.body).toContainEqual({
      id: run.id,
      requestedBy: 'cron',
      status: 'running',
      windowStart: '2027-01-01T09:00:00.000Z',
      windowEnd: '2027-01-01T12:00:00.000Z',
      gamesCount: 0,
      recipients: 0,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    const one = await t.http.get('/api/admin/notifications/digest-runs').query({ limit: '1' }).set(key()).expect(200);
    expect(one.body).toHaveLength(1);
  });

  it('400s for a limit out of range', async () => {
    await t.http.get('/api/admin/notifications/digest-runs').query({ limit: 0 }).set(key()).expect(400);
    await t.http.get('/api/admin/notifications/digest-runs').query({ limit: 101 }).set(key()).expect(400);
  });
});

describe('GET /api/notifications/unsubscribe', () => {
  const webUrl = () => process.env.WEB_URL!;
  const preference = async (userId: string) =>
    (await db.select().from(schema.notificationPreferences).where(inArray(schema.notificationPreferences.userId, [userId])))[0];

  it('turns off new-games emails for the token\'s user and redirects to the web page', async () => {
    const user = await insertUser(db);
    created.users.push(user.id);

    const res = await t.http.get('/api/notifications/unsubscribe').query({ token: signUnsubscribeToken(user.id) }).expect(303);
    expect(res.headers.location).toBe(`${webUrl()}/unsubscribed`);
    expect(await preference(user.id)).toMatchObject({ newGamesEmail: false });

    // A second click is harmless.
    await t.http.get('/api/notifications/unsubscribe').query({ token: signUnsubscribeToken(user.id) }).expect(303);
    expect(await preference(user.id)).toMatchObject({ newGamesEmail: false });
  });

  it('redirects to the invalid-link page for a forged, missing or orphaned token, changing nothing', async () => {
    const user = await insertUser(db);
    created.users.push(user.id);
    const invalid = `${webUrl()}/unsubscribed?status=invalid`;

    for (const query of [{ token: `${user.id}.forged` }, {}, { token: signUnsubscribeToken(randomUUID()) }]) {
      const res = await t.http.get('/api/notifications/unsubscribe').query(query).expect(303);
      expect(res.headers.location).toBe(invalid);
    }
    expect(await preference(user.id)).toBeUndefined();
  });
});

describe('Swagger', () => {
  it('documents both admin endpoints under the admin notifications tag, with the admin key', async () => {
    const doc = (await t.http.get('/api/docs-json').expect(200)).body;
    const post = doc.paths['/api/admin/notifications/new-games'].post;
    const get = doc.paths['/api/admin/notifications/digest-runs'].get;
    for (const op of [post, get]) {
      expect(op.tags).toEqual(['admin: notifications']);
      expect(op.security).toEqual([{ 'admin-key': [] }]);
    }
    expect(post.responses).toHaveProperty('202');
    expect(get.parameters).toEqual([expect.objectContaining({ name: 'limit', in: 'query', schema: expect.objectContaining({ minimum: 1, maximum: 100 }) })]);
    expect(doc.components.schemas.DigestRunStatus.enum).toEqual(['running', 'sent', 'skipped', 'failed']);
  });
});
