import { Inject, Injectable } from '@nestjs/common';
import { EVENTS } from '@stark/shared';
import type { DigestRun } from '../db/schema';
import { sendEvent } from '../inngest/client';
import { DIGEST_REPOSITORY, type DigestRepository } from './digest.repository';
import {
  NOTIFICATION_PREFERENCES_REPOSITORY,
  type NotificationPreferencesRepository,
} from './notification-preferences.repository';
import type { DigestRequestedDto, DigestRunDto } from './notifications.dto';
import { verifyUnsubscribeToken } from './unsubscribe-token';

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DIGEST_REPOSITORY) private readonly digests: DigestRepository,
    @Inject(NOTIFICATION_PREFERENCES_REPOSITORY) private readonly preferences: NotificationPreferencesRepository,
  ) {}

  /** Queues a digest run. The function itself decides whether there is anything to send. */
  async requestDigest(): Promise<DigestRequestedDto> {
    const { ids } = await sendEvent(EVENTS.digestRequested, { requestedBy: 'admin' });
    return { eventId: ids[0] };
  }

  async listRuns(limit = 20): Promise<DigestRunDto[]> {
    return (await this.digests.listRuns(limit)).map(toRunDto);
  }

  /** Turns off new-games emails for the token's user. False for a forged token or a deleted user. */
  async unsubscribe(token: unknown): Promise<boolean> {
    const userId = verifyUnsubscribeToken(token);
    return userId ? this.preferences.setNewGamesEmail(userId, false) : false;
  }
}

function toRunDto(run: DigestRun): DigestRunDto {
  const { id, requestedBy, status, gamesCount, recipients } = run;
  return {
    id,
    requestedBy,
    status,
    windowStart: run.windowStart.toISOString(),
    windowEnd: run.windowEnd.toISOString(),
    gamesCount,
    recipients,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
  };
}
