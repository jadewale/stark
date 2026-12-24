import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/test-app';

describe('health endpoints', () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.app.close());

  it('GET /api/health answers ok without touching the database', async () => {
    const res = await t.http.get('/api/health').expect(200);
    expect(res.body).toEqual({ ok: true, machine: 'local', region: 'local' });
  });

  it('GET /api/health/db round-trips to stark_test', async () => {
    const res = await t.http.get('/api/health/db').expect(200);
    expect(res.body).toMatchObject({ ok: true, ms: expect.any(Number) });
  });
});
