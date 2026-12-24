// Integration helpers. Test code may use db directly; the repository rule covers src/ only.
import { expect } from 'vitest';
import { pgError } from '../../src/admin/db-errors';
import { db } from '../../src/db';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Executor = typeof db | Tx;

class Rollback extends Error {}

/** Runs `fn` in a transaction that is always rolled back, so nothing it writes survives. */
export async function withRollback(fn: (tx: Tx) => Promise<void>): Promise<void> {
  await db
    .transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
}

/** Asserts the query fails on the named database constraint. */
export async function expectConstraint(query: Promise<unknown>, constraint: string): Promise<void> {
  const error = await query.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, `expected a ${constraint} violation, but the query succeeded`).toBeDefined();
  expect(pgError(error)?.constraint).toBe(constraint);
}
