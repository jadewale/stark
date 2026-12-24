import { randomUUID } from 'node:crypto';
import type { McpTokenInfo, McpTokensRepository } from '../../src/mcp/mcp-tokens.repository';

type Row = McpTokenInfo & { userId: string; tokenHash: string };

/** In-memory McpTokensRepository. `rows` shows exactly what would be stored. */
export class FakeMcpTokensRepository implements McpTokensRepository {
  rows: Row[] = [];

  async create(userId: string, name: string, tokenHash: string) {
    const row: Row = { id: randomUUID(), userId, name, tokenHash, createdAt: new Date(), lastUsedAt: null };
    this.rows.push(row);
    return info(row);
  }

  async useByHash(tokenHash: string) {
    const row = this.rows.find((r) => r.tokenHash === tokenHash);
    if (!row) return undefined;
    row.lastUsedAt = new Date();
    return { userId: row.userId };
  }

  async list(userId: string) {
    return this.rows.filter((r) => r.userId === userId).map(info);
  }

  async delete(userId: string, id: string) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !(r.id === id && r.userId === userId));
    return this.rows.length < before;
  }
}

const info = ({ id, name, createdAt, lastUsedAt }: Row): McpTokenInfo => ({ id, name, createdAt, lastUsedAt });
