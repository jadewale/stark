import { describe, expect, it } from 'vitest';
import { signUnsubscribeToken, verifyUnsubscribeToken } from '../../src/notifications/unsubscribe-token';

const userId = '8f14e45f-ceea-467f-a8f6-6d2b8e3c1a2b';

describe('unsubscribe token', () => {
  it('verifies as the user it was signed for', () => {
    expect(verifyUnsubscribeToken(signUnsubscribeToken(userId))).toBe(userId);
  });

  it('is stable, so every email to a user carries the same link', () => {
    expect(signUnsubscribeToken(userId)).toBe(signUnsubscribeToken(userId));
  });

  it('rejects a token moved to another user', () => {
    const [, sig] = signUnsubscribeToken(userId).split('.');
    expect(verifyUnsubscribeToken(`00000000-0000-0000-0000-000000000000.${sig}`)).toBeNull();
  });

  it('rejects a changed signature', () => {
    const token = signUnsubscribeToken(userId);
    expect(verifyUnsubscribeToken(token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA'))).toBeNull();
  });

  it.each([undefined, '', userId, `${userId}.`, '.sig', `${signUnsubscribeToken(userId)}.extra`, ['a.b']])('rejects %j', (token) => {
    expect(verifyUnsubscribeToken(token)).toBeNull();
  });
});
