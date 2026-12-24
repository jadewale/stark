import { OnGatewayConnection, OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { SocketPayloads } from '@stark/shared';
import { config } from '../config';
import { RealtimeTokenService } from './realtime-token.service';

export const userRoom = (userId: string) => `user:${userId}`;

/** socket.io on the API's HTTP server (path /socket.io). Each socket joins its user's private room. */
@WebSocketGateway({ cors: { origin: config.webUrl, credentials: true } })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  // Set in afterInit: a @WebSocketServer() property setter was never called in testing, so emits went nowhere.
  private server?: Server;

  constructor(private readonly tokens: RealtimeTokenService) {}

  afterInit(server: Server) {
    this.server = server;
  }

  async handleConnection(socket: Socket) {
    const userId = this.tokens.verify(socket.handshake.auth?.token);
    if (!userId) {
      socket.disconnect(true);
      return;
    }
    await socket.join(userRoom(userId));
  }

  emitToUser<E extends keyof SocketPayloads>(userId: string, event: E, payload: SocketPayloads[E]) {
    if (!this.server) throw new Error('socket.io server is not ready; message not sent');
    this.server.to(userRoom(userId)).emit(event, payload);
  }
}
