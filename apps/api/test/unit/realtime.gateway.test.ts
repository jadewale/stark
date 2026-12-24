import { describe, expect, it, vi } from 'vitest';
import type { Server, Socket } from 'socket.io';
import { SOCKET_EVENTS } from '@stark/shared';
import { RealtimeGateway } from '../../src/realtime/realtime.gateway';
import { RealtimeTokenService } from '../../src/realtime/realtime-token.service';
import { SocketIoUserNotifier } from '../../src/realtime/socket-io-user-notifier';

const tokens = new RealtimeTokenService();

function fakeSocket(token: unknown) {
  return {
    handshake: { auth: { token } },
    join: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
  };
}

function fakeServer() {
  const emit = vi.fn();
  const to = vi.fn().mockReturnValue({ emit });
  return { server: { to } as unknown as Server, to, emit };
}

const payload = { requestId: 'r1', gameId: 'g1', teamId: 't1', reason: 'game_not_available' as const, message: 'Game not available' };

describe('RealtimeGateway', () => {
  it("joins a socket with a valid token to its user's room", async () => {
    const socket = fakeSocket(tokens.issue('user-1').token);
    await new RealtimeGateway(tokens).handleConnection(socket as unknown as Socket);
    expect(socket.join).toHaveBeenCalledWith('user:user-1');
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it.each([['a bad token', 'not-a-token'], ['no token', undefined]])('disconnects a socket with %s', async (_, token) => {
    const socket = fakeSocket(token);
    await new RealtimeGateway(tokens).handleConnection(socket as unknown as Socket);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('throws instead of dropping an emit before the server is ready', () => {
    expect(() => new RealtimeGateway(tokens).emitToUser('user-1', SOCKET_EVENTS.joinFailed, payload)).toThrow(/not ready/);
  });

  it("emits to the user's room once afterInit has run", () => {
    const gateway = new RealtimeGateway(tokens);
    const { server, to, emit } = fakeServer();
    gateway.afterInit(server);
    gateway.emitToUser('user-1', SOCKET_EVENTS.joinFailed, payload);
    expect(to).toHaveBeenCalledWith('user:user-1');
    expect(emit).toHaveBeenCalledWith(SOCKET_EVENTS.joinFailed, payload);
  });
});

describe('SocketIoUserNotifier', () => {
  it('sends through the gateway', () => {
    const gateway = new RealtimeGateway(tokens);
    const { server, to, emit } = fakeServer();
    gateway.afterInit(server);
    new SocketIoUserNotifier(gateway).notify('user-1', SOCKET_EVENTS.joinFailed, payload);
    expect(to).toHaveBeenCalledWith('user:user-1');
    expect(emit).toHaveBeenCalledWith(SOCKET_EVENTS.joinFailed, payload);
  });
});
