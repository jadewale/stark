import { EVENTS } from '@stark/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendEvent } from '../../src/inngest/client';
import type { NotificationPreferencesRepository } from '../../src/notifications/notification-preferences.repository';
import { NotificationsService } from '../../src/notifications/notifications.service';
import { signUnsubscribeToken } from '../../src/notifications/unsubscribe-token';
import { FakeDigestRepository } from '../helpers/fake-digest-repository';

vi.mock('../../src/inngest/client', () => ({ sendEvent: vi.fn() }));

class FakePreferences implements NotificationPreferencesRepository {
  users = new Set(['u1']);
  newGamesEmail = new Map<string, boolean>();
  async setNewGamesEmail(userId: string, enabled: boolean) {
    if (!this.users.has(userId)) return false;
    this.newGamesEmail.set(userId, enabled);
    return true;
  }
}

describe('NotificationsService', () => {
  let digests: FakeDigestRepository;
  let preferences: FakePreferences;
  let service: NotificationsService;
  beforeEach(() => {
    vi.mocked(sendEvent).mockReset();
    digests = new FakeDigestRepository();
    preferences = new FakePreferences();
    service = new NotificationsService(digests, preferences);
  });

  it('requests a digest as the admin and returns the event id', async () => {
    vi.mocked(sendEvent).mockResolvedValue({ ids: ['evt-1'] });
    await expect(service.requestDigest()).resolves.toEqual({ eventId: 'evt-1' });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.digestRequested, { requestedBy: 'admin' });
  });

  it('turns off new-games emails for a valid token', async () => {
    await expect(service.unsubscribe(signUnsubscribeToken('u1'))).resolves.toBe(true);
    expect(preferences.newGamesEmail.get('u1')).toBe(false);
  });

  it('rejects a forged token without touching preferences', async () => {
    await expect(service.unsubscribe('u1.forged')).resolves.toBe(false);
    expect(preferences.newGamesEmail.size).toBe(0);
  });

  it('returns false for a valid token whose user is gone', async () => {
    await expect(service.unsubscribe(signUnsubscribeToken('deleted'))).resolves.toBe(false);
  });

  it('lists runs newest first as ISO strings', async () => {
    const window = { start: new Date('2027-01-01T09:00:00.000Z'), end: new Date('2027-01-01T12:00:00.000Z') };
    await digests.openRun({ inngestRunId: 'a', requestedBy: 'cron', window });
    await digests.openRun({ inngestRunId: 'b', requestedBy: 'admin', window });
    const runs = await service.listRuns(1);
    expect(runs).toEqual([
      expect.objectContaining({ id: 'run-2', requestedBy: 'admin', status: 'running', windowStart: '2027-01-01T09:00:00.000Z' }),
    ]);
  });
});
