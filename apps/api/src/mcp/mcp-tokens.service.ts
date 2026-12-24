import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { MCP_TOKENS_REPOSITORY, type McpTokenInfo, type McpTokensRepository } from './mcp-tokens.repository';

/** Every token starts with this, so a leaked one is easy to spot in logs and secret scanners. */
export const MCP_TOKEN_PREFIX = 'stark_mcp_';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Personal access tokens a signed-in player creates to use the MCP server's player tools. */
@Injectable()
export class McpTokensService {
  constructor(@Inject(MCP_TOKENS_REPOSITORY) private readonly repo: McpTokensRepository) {}

  /** Creates a token. The plain token is returned only here; only its hash is stored. */
  async issue(userId: string, name: string): Promise<McpTokenInfo & { token: string }> {
    const token = MCP_TOKEN_PREFIX + randomBytes(32).toString('base64url');
    return { ...(await this.repo.create(userId, name, hash(token))), token };
  }

  /** The user a token belongs to, or undefined for an unknown token. */
  async userFor(token: string): Promise<string | undefined> {
    if (!token.startsWith(MCP_TOKEN_PREFIX)) return undefined;
    return (await this.repo.useByHash(hash(token)))?.userId;
  }

  list(userId: string): Promise<McpTokenInfo[]> {
    return this.repo.list(userId);
  }

  async revoke(userId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(userId, id))) throw new NotFoundException('Token not found');
  }
}
