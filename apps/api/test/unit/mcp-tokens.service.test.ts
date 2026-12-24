import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { MCP_TOKEN_PREFIX, McpTokensService } from '../../src/mcp/mcp-tokens.service';
import { FakeMcpTokensRepository } from '../helpers/fake-mcp-tokens-repository';

describe('McpTokensService', () => {
  let repo: FakeMcpTokensRepository;
  let service: McpTokensService;
  beforeEach(() => {
    repo = new FakeMcpTokensRepository();
    service = new McpTokensService(repo);
  });

  it('issues a prefixed token and stores only its hash', async () => {
    const issued = await service.issue('u1', 'Claude');
    expect(issued.token.startsWith(MCP_TOKEN_PREFIX)).toBe(true);
    expect(issued.token.length).toBeGreaterThan(40);
    expect(JSON.stringify(repo.rows)).not.toContain(issued.token);
  });

  it('resolves a token to its owner and marks it used', async () => {
    const { token } = await service.issue('u1', 'Claude');
    await expect(service.userFor(token)).resolves.toBe('u1');
    expect(repo.rows[0].lastUsedAt).toBeInstanceOf(Date);
  });

  it('rejects unknown, altered and revoked tokens', async () => {
    const { id, token } = await service.issue('u1', 'Claude');
    await expect(service.userFor(`${token}x`)).resolves.toBeUndefined();
    await expect(service.userFor('unit-test-admin-key')).resolves.toBeUndefined();
    await service.revoke('u1', id);
    await expect(service.userFor(token)).resolves.toBeUndefined();
  });

  it("can't revoke another user's token", async () => {
    const { id } = await service.issue('u1', 'Claude');
    await expect(service.revoke('u2', id)).rejects.toBeInstanceOf(NotFoundException);
    expect(await service.list('u1')).toHaveLength(1);
  });
});
