import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { baseColumns } from './columns';

/** Personal access tokens for the MCP server. Only the SHA-256 of the token is stored. */
export const mcpTokens = pgTable('mcp_tokens', {
  ...baseColumns,
  userId: uuid('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
});

export type McpToken = typeof mcpTokens.$inferSelect;
