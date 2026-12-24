import { describe, expect, it } from 'vitest';
import { HealthController } from '../../src/health/health.controller';
import { FakeHealthRepository } from '../helpers/fake-health-repository';

describe('HealthController', () => {
  it('reports the database as up after a ping', async () => {
    const repo = new FakeHealthRepository();
    const res = await new HealthController(repo).dbHealth();
    expect(res).toMatchObject({ ok: true, ms: expect.any(Number) });
    expect(repo.pings).toBe(1);
  });

  it('lets a failed ping propagate, so /health/db answers 500', async () => {
    const repo = new FakeHealthRepository();
    repo.failWith = new Error('connection refused');
    await expect(new HealthController(repo).dbHealth()).rejects.toThrow('connection refused');
  });
});
