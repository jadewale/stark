import { Module } from '@nestjs/common';
import { RealtimeController } from './realtime.controller';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeTokenService } from './realtime-token.service';
import { SocketIoUserNotifier } from './socket-io-user-notifier';
import { USER_NOTIFIER } from './user-notifier';

// One Fly machine today, so every socket is on the machine that emits. With more machines,
// add the socket.io Redis adapter so an emit reaches users connected elsewhere.
@Module({
  controllers: [RealtimeController],
  providers: [
    RealtimeTokenService,
    RealtimeGateway,
    SocketIoUserNotifier,
    { provide: USER_NOTIFIER, useExisting: SocketIoUserNotifier },
  ],
  exports: [USER_NOTIFIER],
})
export class RealtimeModule {}
