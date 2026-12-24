import { Inject, Module, OnModuleInit } from '@nestjs/common';
import { AdminKeyGuard } from '../auth/guards';
import { AdminNotificationsController } from './admin-notifications.controller';
import { DIGEST_REPOSITORY, type DigestRepository, DrizzleDigestRepository } from './digest.repository';
import { provideDigestRepository } from './new-games-digest';
import {
  DrizzleNotificationPreferencesRepository,
  NOTIFICATION_PREFERENCES_REPOSITORY,
} from './notification-preferences.repository';
import { NotificationsService } from './notifications.service';
import { UnsubscribeController } from './unsubscribe.controller';

/** The new-games digest: its Inngest function, the admin trigger and run list, and unsubscribe links. */
@Module({
  controllers: [AdminNotificationsController, UnsubscribeController],
  providers: [
    NotificationsService,
    AdminKeyGuard,
    { provide: DIGEST_REPOSITORY, useClass: DrizzleDigestRepository },
    { provide: NOTIFICATION_PREFERENCES_REPOSITORY, useClass: DrizzleNotificationPreferencesRepository },
  ],
})
export class NotificationsModule implements OnModuleInit {
  constructor(@Inject(DIGEST_REPOSITORY) private readonly digests: DigestRepository) {}

  onModuleInit() {
    provideDigestRepository(this.digests);
  }
}
