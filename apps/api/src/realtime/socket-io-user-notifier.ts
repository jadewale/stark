import { Injectable } from '@nestjs/common';
import type { SocketPayloads } from '@stark/shared';
import { RealtimeGateway } from './realtime.gateway';
import type { UserNotifier } from './user-notifier';

/** UserNotifier over socket.io. Emits reach sockets on this machine only (see the Redis adapter note in RealtimeModule). */
@Injectable()
export class SocketIoUserNotifier implements UserNotifier {
  constructor(private readonly gateway: RealtimeGateway) {}

  notify<E extends keyof SocketPayloads>(userId: string, event: E, payload: SocketPayloads[E]) {
    this.gateway.emitToUser(userId, event, payload);
  }
}
