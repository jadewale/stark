import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { config } from '../config';
import { auth, Session } from './auth';

type SessionRequest = Request & { session?: Session };

/** Requires a signed-in user (Better Auth session cookie). Use @CurrentUser() to read them. */
@Injectable()
export class SessionGuard implements CanActivate {
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<SessionRequest>();
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) throw new UnauthorizedException();
    req.session = session;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<SessionRequest>().session!.user,
);

export const ADMIN_KEY_HEADER = 'x-admin-key';

/** Admin endpoints are called from Swagger with the x-admin-key header (Authorize button). */
@Injectable()
export class AdminKeyGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    if (!isAdminKey(ctx.switchToHttp().getRequest<Request>().headers[ADMIN_KEY_HEADER])) throw new UnauthorizedException();
    return true;
  }
}

/** Timing-safe check of an x-admin-key header value against the configured key. */
export function isAdminKey(header: string | string[] | undefined): boolean {
  const given = Buffer.from(String(header ?? ''));
  const expected = Buffer.from(config.adminApiKey);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
