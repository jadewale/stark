import { describe, expect, it } from 'vitest';
import { DrizzleHealthRepository } from '../../src/health/health.repository';

describe('DrizzleHealthRepository', () => {
  it('pings stark_test', async () => {
    await expect(new DrizzleHealthRepository().ping()).resolves.toBeUndefined();
  });
});
