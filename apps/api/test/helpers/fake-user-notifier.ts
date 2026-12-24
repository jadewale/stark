import type { SocketPayloads } from '@stark/shared';
import type { UserNotifier } from '../../src/realtime/user-notifier';

/** Records every notification instead of sending it. */
export class FakeUserNotifier implements UserNotifier {
  sent: { userId: string; event: keyof SocketPayloads; payload: unknown }[] = [];

  notify<E extends keyof SocketPayloads>(userId: string, event: E, payload: SocketPayloads[E]) {
    this.sent.push({ userId, event, payload });
  }
}
