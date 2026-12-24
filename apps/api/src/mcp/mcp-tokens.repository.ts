import { Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { db, schema } from '../db';
import type { McpToken } from '../db/schema';

const { mcpTokens } = schema;

export type McpTokenInfo = Pick<McpToken, 'id' | 'name' | 'createdAt' | 'lastUsedAt'>;

/** Personal access tokens, stored by hash. */
export interface McpTokensRepository {
  create(userId: string, name: string, tokenHash: string): Promise<McpTokenInfo>;
  /** The owner of the token with this hash, marking it used. Undefined if no such token. */
  useByHash(tokenHash: string): Promise<{ userId: string } | undefined>;
  /** The user's tokens, newest first. */
  list(userId: string): Promise<McpTokenInfo[]>;
  /** Deletes the user's token. Returns false if they have no token with that id. */
  delete(userId: string, id: string): Promise<boolean>;
}

export const MCP_TOKENS_REPOSITORY = Symbol('McpTokensRepository');

const info = { id: mcpTokens.id, name: mcpTokens.name, createdAt: mcpTokens.createdAt, lastUsedAt: mcpTokens.lastUsedAt };

@Injectable()
export class DrizzleMcpTokensRepository implements McpTokensRepository {
  async create(userId: string, name: string, tokenHash: string) {
    const [row] = await db.insert(mcpTokens).values({ userId, name, tokenHash }).returning(info);
    return row;
  }

  async useByHash(tokenHash: string) {
    const [row] = await db
      .update(mcpTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(mcpTokens.tokenHash, tokenHash))
      .returning({ userId: mcpTokens.userId });
    return row;
  }

  list(userId: string) {
    return db.select(info).from(mcpTokens).where(eq(mcpTokens.userId, userId)).orderBy(desc(mcpTokens.createdAt));
  }

  async delete(userId: string, id: string) {
    const rows = await db
      .delete(mcpTokens)
      .where(and(eq(mcpTokens.id, id), eq(mcpTokens.userId, userId)))
      .returning({ id: mcpTokens.id });
    return rows.length > 0;
  }
}
