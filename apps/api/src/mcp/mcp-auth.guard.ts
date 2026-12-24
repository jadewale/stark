import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { ADMIN_KEY_HEADER, isAdminKey } from '../auth/guards';
import { McpTokensService } from './mcp-tokens.service';
import type { McpPrincipal } from './principal';

export type McpRequest = Request & { mcpPrincipal?: McpPrincipal };

/**
 * Admins send x-admin-key; players send `Authorization: Bearer <personal access token>`. A request
 * that sends an admin key is judged on that key alone, so a wrong key never falls back to a token.
 */
@Injectable()
export class McpAuthGuard implements CanActivate {
  constructor(private readonly tokens: McpTokensService) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<McpRequest>();
    req.mcpPrincipal = await this.principal(req);
    return true;
  }

  private async principal(req: Request): Promise<McpPrincipal> {
    const adminKey = req.headers[ADMIN_KEY_HEADER];
    if (adminKey !== undefined) {
      if (isAdminKey(adminKey)) return { role: 'admin' };
      throw new UnauthorizedException('Wrong x-admin-key');
    }
    const token = /^Bearer (.+)$/i.exec(req.headers.authorization ?? '')?.[1]?.trim();
    const userId = token && (await this.tokens.userFor(token));
    if (userId) return { role: 'player', userId };
    throw new UnauthorizedException(
      token ? 'Unknown or revoked token' : 'Send x-admin-key (admin) or Authorization: Bearer <token> (player)',
    );
  }
}
