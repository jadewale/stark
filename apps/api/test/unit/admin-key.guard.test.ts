import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ADMIN_KEY_HEADER, AdminKeyGuard } from '../../src/auth/guards';
import { httpContext } from '../helpers/http-context';

const KEY = process.env.ADMIN_API_KEY!;
const guard = new AdminKeyGuard();
const withKey = (key?: string) => httpContext({ [ADMIN_KEY_HEADER]: key }).ctx;

describe('AdminKeyGuard', () => {
  it('lets the right key through', () => {
    expect(guard.canActivate(withKey(KEY))).toBe(true);
  });

  it('rejects a wrong key of the same length', () => {
    const wrong = KEY.slice(0, -1) + (KEY.endsWith('x') ? 'y' : 'x');
    expect(() => guard.canActivate(withKey(wrong))).toThrow(UnauthorizedException);
  });

  it('rejects a missing header', () => {
    expect(() => guard.canActivate(withKey(undefined))).toThrow(UnauthorizedException);
  });

  // timingSafeEqual throws RangeError on unequal lengths; the guard must answer 401 instead.
  it.each([
    ['shorter', KEY.slice(0, 3)],
    ['longer', `${KEY}-and-more`],
  ])('rejects a %s key with 401, not a crash', (_, key) => {
    expect(() => guard.canActivate(withKey(key))).toThrow(UnauthorizedException);
  });
});
