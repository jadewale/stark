import { describe, expect, it } from 'vitest';
import { RealtimeTokenService } from '../../src/realtime/realtime-token.service';

describe('RealtimeTokenService', () => {
  const tokens = new RealtimeTokenService();
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);

  it('issues a token that verifies as its user for 5 minutes', () => {
    const { token, expiresAt } = tokens.issue('user-1', now);
    expect(expiresAt).toBe(new Date(now + 5 * 60 * 1000).toISOString());
    expect(tokens.verify(token, now + 4 * 60 * 1000)).toBe('user-1');
  });

  it('rejects an expired token', () => {
    const { token } = tokens.issue('user-1', now);
    expect(tokens.verify(token, now + 5 * 60 * 1000 + 1)).toBeNull();
  });

  it('rejects a token whose payload was changed', () => {
    const { token } = tokens.issue('user-1', now);
    const [, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'user-2', exp: now + 60_000 })).toString('base64url');
    expect(tokens.verify(`${forged}.${sig}`, now)).toBeNull();
  });

  it('rejects a token whose signature was changed', () => {
    const { token } = tokens.issue('user-1', now);
    const tampered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    expect(tokens.verify(tampered, now)).toBeNull();
  });

  it.each([undefined, null, 42, '', 'no-dot', 'a.b.c', '.sig'])('rejects malformed input %j', (input) => {
    expect(tokens.verify(input, now)).toBeNull();
  });
});
