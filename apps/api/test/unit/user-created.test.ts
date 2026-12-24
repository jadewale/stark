import { EVENTS } from '@stark/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onUserCreated } from '../../src/auth/user-created';

const user = { id: 'u1', email: 'ada@example.test', name: 'Ada' };

describe('onUserCreated (Better Auth user.create.after hook)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends user/signed-up with the new user', async () => {
    const send = vi.fn().mockResolvedValue({ ids: ['e1'] });
    await onUserCreated(user, send);
    expect(send).toHaveBeenCalledWith(
      EVENTS.userSignedUp,
      { userId: 'u1', email: 'ada@example.test', name: 'Ada' },
      { id: 'user-signed-up-u1' },
    );
  });

  it('does not fail sign-up when the send fails', async () => {
    const send = vi.fn().mockRejectedValue(new Error('inngest down'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(onUserCreated(user, send)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('u1'), expect.any(Error));
  });
});
