import type { HealthRepository } from '../../src/health/health.repository';

/**
 * The fake-repository pattern: implement the interface in memory, expose knobs for the test, and
 * inject it where the Drizzle class would go. Unit tests then need no database.
 */
export class FakeHealthRepository implements HealthRepository {
  pings = 0;
  failWith?: Error;

  async ping() {
    this.pings++;
    if (this.failWith) throw this.failWith;
  }
}
