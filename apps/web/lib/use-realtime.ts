'use client';

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  SOCKET_EVENTS,
  type RealtimeTokenResponse,
  type SocketPayloads,
} from './contracts';
import { createMockRealtimeTransport, isMockApiEnabled } from './mock-api';

export type RealtimeStatus = 'disconnected' | 'connecting' | 'connected';

/**
 * Minimal transport interface so socket.io can be swapped (e.g. SSE or another
 * realtime provider) without changing page or business code.
 */
export interface RealtimeTransport {
  connect(): void;
  disconnect(): void;
  on<E extends keyof SocketPayloads>(event: E, handler: (payload: SocketPayloads[E]) => void): () => void;
  onStatusChange(handler: (status: RealtimeStatus) => void): () => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

async function fetchRealtimeToken(): Promise<string> {
  const res = await fetch('/api/realtime/token', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Failed to obtain realtime token (${res.status})`);
  }
  const data = (await res.json()) as RealtimeTokenResponse;
  return data.token;
}

export function createSocketIoTransport(apiUrl = API_URL): RealtimeTransport {
  const statusListeners = new Set<(status: RealtimeStatus) => void>();
  let status: RealtimeStatus = 'disconnected';
  let socket: Socket | null = null;
  let disposed = false;

  const setStatus = (next: RealtimeStatus) => {
    if (status === next) return;
    status = next;
    for (const listener of statusListeners) listener(next);
  };

  // Lazy socket creation with a fresh short-lived token fetched on every connect/reconnect.
  const ensureSocket = (): Socket => {
    if (socket) return socket;
    socket = io(apiUrl, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      auth: (cb) => {
        fetchRealtimeToken()
          .then((token) => {
            if (!disposed) cb({ token });
          })
          .catch(() => {
            if (!disposed) cb({});
          });
      },
    });

    socket.on('connect', () => setStatus('connected'));
    socket.on('disconnect', () => {
      if (!disposed) setStatus('disconnected');
    });
    socket.on('connect_error', () => {
      if (!disposed) setStatus('disconnected');
    });
    socket.io.on('reconnect_attempt', () => {
      if (!disposed) setStatus('connecting');
    });

    return socket;
  };

  return {
    connect() {
      disposed = false;
      setStatus('connecting');
      ensureSocket().connect();
    },
    disconnect() {
      disposed = true;
      if (socket) {
        socket.removeAllListeners();
        socket.disconnect();
        socket = null;
      }
      setStatus('disconnected');
    },
    on(event, handler) {
      const s = ensureSocket();
      // socket.io's EventNames typing uses an untyped record by default; narrow to SocketPayloads.
      const wrapped = (payload: SocketPayloads[typeof event]) => handler(payload);
      s.on(event as string, wrapped);
      return () => {
        s.off(event as string, wrapped);
      };
    },
    onStatusChange(handler) {
      statusListeners.add(handler);
      handler(status);
      return () => {
        statusListeners.delete(handler);
      };
    },
  };
}

export interface UseRealtimeOptions {
  enabled: boolean;
  onJoinSucceeded?: (payload: SocketPayloads[typeof SOCKET_EVENTS.joinSucceeded]) => void;
  onJoinFailed?: (payload: SocketPayloads[typeof SOCKET_EVENTS.joinFailed]) => void;
  /** Override the transport factory (useful for tests or swapping providers). */
  createTransport?: () => RealtimeTransport;
}

export function useRealtime({
  enabled,
  onJoinSucceeded,
  onJoinFailed,
  createTransport,
}: UseRealtimeOptions) {
  const [status, setStatus] = useState<RealtimeStatus>('disconnected');
  const handlersRef = useRef({ onJoinSucceeded, onJoinFailed });
  handlersRef.current = { onJoinSucceeded, onJoinFailed };

  useEffect(() => {
    if (!enabled) {
      setStatus('disconnected');
      return;
    }

    const transport =
      createTransport?.() ??
      (isMockApiEnabled ? createMockRealtimeTransport() : createSocketIoTransport());

    const offStatus = transport.onStatusChange(setStatus);
    const offSucceeded = transport.on(SOCKET_EVENTS.joinSucceeded, (payload) => {
      handlersRef.current.onJoinSucceeded?.(payload);
    });
    const offFailed = transport.on(SOCKET_EVENTS.joinFailed, (payload) => {
      handlersRef.current.onJoinFailed?.(payload);
    });

    transport.connect();

    return () => {
      offSucceeded();
      offFailed();
      offStatus();
      transport.disconnect();
    };
  }, [enabled, createTransport]);

  return { status };
}
