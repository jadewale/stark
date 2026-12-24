import { UnauthorizedException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auth, type Session } from '../../src/auth/auth';
import { SessionGuard } from '../../src/auth/guards';
import { httpContext } from '../helpers/http-context';

describe('SessionGuard', () => {
  const guard = new SessionGuard();
  afterEach(() => vi.restoreAllMocks());

  it('answers 401 when the request has no session cookie', async () => {
    await expect(guard.canActivate(httpContext().ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('attaches the session to the request when there is one', async () => {
    const session = { user: { id: 'u1' }, session: { id: 's1' } } as unknown as Session;
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(session as never);
    const { ctx, request } = httpContext({ cookie: 'better-auth.session_token=abc' });

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request).toMatchObject({ session });
  });
});
