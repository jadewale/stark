import { UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { McpAuthGuard } from '../../src/mcp/mcp-auth.guard';
import { McpTokensService } from '../../src/mcp/mcp-tokens.service';
import { FakeMcpTokensRepository } from '../helpers/fake-mcp-tokens-repository';
import { httpContext } from '../helpers/http-context';

const ADMIN_KEY = 'unit-test-admin-key';

describe('McpAuthGuard', () => {
  let guard: McpAuthGuard;
  let token: string;
  beforeEach(async () => {
    const tokens = new McpTokensService(new FakeMcpTokensRepository());
    guard = new McpAuthGuard(tokens);
    token = (await tokens.issue('u1', 'Claude')).token;
  });

  async function principal(headers: Record<string, string>) {
    const { ctx, request } = httpContext(headers);
    await guard.canActivate(ctx);
    return (request as { mcpPrincipal?: unknown }).mcpPrincipal;
  }

  it('makes the admin key an admin', async () => {
    await expect(principal({ 'x-admin-key': ADMIN_KEY })).resolves.toEqual({ role: 'admin' });
  });

  it('makes a player token that player', async () => {
    await expect(principal({ authorization: `Bearer ${token}` })).resolves.toEqual({ role: 'player', userId: 'u1' });
  });

  it.each([
    ['no credentials', {}],
    ['a wrong admin key', { 'x-admin-key': 'wrong' }],
    ['a player token as the admin key', { 'x-admin-key': 'TOKEN' }],
    ['the admin key as a bearer token', { authorization: `Bearer ${ADMIN_KEY}` }],
    ['an unknown token', { authorization: 'Bearer stark_mcp_nope' }],
    ['a wrong admin key next to a valid token', { 'x-admin-key': 'wrong', authorization: 'Bearer TOKEN' }],
  ])('rejects %s', async (_, headers: Record<string, string>) => {
    const filled = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, v.replace('TOKEN', token)]));
    await expect(principal(filled)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
