import { Injectable, Logger } from '@nestjs/common';
import type { SocketPayloads } from '@stark/shared';
import type { UserNotifier } from './user-notifier';

/** Writes notifications to the log instead of a socket. Bound until SocketIoUserNotifier is available. */
@Injectable()
export class LoggingUserNotifier implements UserNotifier {
  private readonly logger = new Logger('UserNotifier');

  notify<E extends keyof SocketPayloads>(userId: string, event: E, payload: SocketPayloads[E]) {
    this.logger.log(JSON.stringify({ userId, event, payload }));
  }
}
