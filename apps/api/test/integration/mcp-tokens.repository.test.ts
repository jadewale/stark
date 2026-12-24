// DrizzleMcpTokensRepository uses the shared db, so tests delete the users they create
// (tokens cascade) in afterEach instead of rolling back.
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { db, schema } from '../../src/db';
import { DrizzleMcpTokensRepository } from '../../src/mcp/mcp-tokens.repository';
import { insertUser } from '../helpers/factories';

const repo = new DrizzleMcpTokensRepository();
const users: string[] = [];

async function user() {
  const row = await insertUser(db);
  users.push(row.id);
  return row;
}
const hash = () => crypto.randomUUID();

afterEach(async () => {
  if (users.length) await db.delete(schema.user).where(inArray(schema.user.id, users.splice(0)));
});

describe('DrizzleMcpTokensRepository', () => {
  it('creates a token and finds its owner by hash, stamping lastUsedAt', async () => {
    const u = await user();
    const h = hash();
    const created = await repo.create(u.id, 'Claude', h);
    expect(created).toMatchObject({ name: 'Claude', lastUsedAt: null });

    await expect(repo.useByHash(h)).resolves.toEqual({ userId: u.id });
    const [listed] = await repo.list(u.id);
    expect(listed.lastUsedAt).toBeInstanceOf(Date);
    await expect(repo.useByHash(hash())).resolves.toBeUndefined();
  });

  it("lists and deletes only the user's own tokens", async () => {
    const [a, b] = [await user(), await user()];
    const mine = await repo.create(a.id, 'one', hash());
    await repo.create(a.id, 'two', hash());
    await repo.create(b.id, 'theirs', hash());

    expect((await repo.list(a.id)).map((t) => t.name).sort()).toEqual(['one', 'two']);
    await expect(repo.delete(b.id, mine.id)).resolves.toBe(false);
    await expect(repo.delete(a.id, mine.id)).resolves.toBe(true);
    expect((await repo.list(a.id)).map((t) => t.name)).toEqual(['two']);
  });

  it('drops tokens with their user', async () => {
    const u = await user();
    const h = hash();
    await repo.create(u.id, 'Claude', h);
    await db.delete(schema.user).where(inArray(schema.user.id, users.splice(0)));
    await expect(repo.useByHash(h)).resolves.toBeUndefined();
  });
});
