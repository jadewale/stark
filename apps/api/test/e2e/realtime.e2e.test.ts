import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SOCKET_EVENTS, type RealtimeTokenResponse, type SocketPayloads } from '@stark/shared';
import { createApp } from '../../src/app';
import { auth, type Session } from '../../src/auth/auth';
import { RealtimeTokenService } from '../../src/realtime/realtime-token.service';
import { USER_NOTIFIER, type UserNotifier } from '../../src/realtime/user-notifier';

// The socket needs a real port, so this boots the app with listen(0) rather than createTestApp().
describe('realtime', () => {
  let app: INestApplication;
  let url: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    app = await createApp({ logger: false });
    await app.listen(0, '127.0.0.1');
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    sockets.splice(0).forEach((s) => s.close());
  });
  afterAll(() => app.close());

  const connect = (token: unknown) => {
    const socket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
    sockets.push(socket);
    return socket;
  };
  const once = <T>(socket: Socket, event: string) => new Promise<T>((resolve) => socket.once(event, resolve));

  it('GET /api/realtime/token answers 401 when signed out', async () => {
    await request(app.getHttpServer()).get('/api/realtime/token').expect(401);
  });

  it('GET /api/realtime/token returns a token for the signed-in user', async () => {
    const session = { user: { id: 'user-e2e' }, session: { id: 's1' } } as unknown as Session;
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(session as never);

    const res = await request(app.getHttpServer()).get('/api/realtime/token').set('cookie', 'x=1').expect(200);
    const body = res.body as RealtimeTokenResponse;
    expect(app.get(RealtimeTokenService).verify(body.token)).toBe('user-e2e');
    expect(Date.parse(body.expiresAt) - Date.now()).toBeGreaterThan(4 * 60 * 1000);
  });

  it("delivers a USER_NOTIFIER message to the user's socket and nobody else's", async () => {
    const tokens = app.get(RealtimeTokenService);
    const mine = connect(tokens.issue('user-a').token);
    const other = connect(tokens.issue('user-b').token);
    await Promise.all([once(mine, 'connect'), once(other, 'connect')]);
    const otherGot = vi.fn();
    other.on(SOCKET_EVENTS.joinFailed, otherGot);
    // Room joins finish just after connect; give the server a tick.
    await new Promise((r) => setTimeout(r, 50));

    const payload: SocketPayloads[typeof SOCKET_EVENTS.joinFailed] = {
      requestId: 'r1', gameId: 'g1', teamId: 't1', reason: 'game_not_available', message: 'Game not available',
    };
    const received = once(mine, SOCKET_EVENTS.joinFailed);
    app.get<UserNotifier>(USER_NOTIFIER).notify('user-a', SOCKET_EVENTS.joinFailed, payload);

    expect(await received).toEqual(payload);
    await new Promise((r) => setTimeout(r, 100));
    expect(otherGot).not.toHaveBeenCalled();
  });

  it('disconnects a socket with a bad token', async () => {
    const socket = connect('not-a-token');
    expect(await once(socket, 'disconnect')).toBe('io server disconnect');
  });
});
