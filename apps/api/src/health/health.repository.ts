import { sql } from 'drizzle-orm';
import { db } from '../db';

export interface HealthRepository {
  /** Round-trips to the database; throws if it is unreachable. */
  ping(): Promise<void>;
}

export const HEALTH_REPOSITORY = Symbol('HEALTH_REPOSITORY');

export class DrizzleHealthRepository implements HealthRepository {
  async ping() {
    await db.execute(sql`select 1`);
  }
}
