'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { SOCKET_EVENTS, type SocketPayloads } from '@stark/shared';
import { gamesApi } from './api';
import { createMockRealtimeTransport, isMockApiEnabled } from './mock-api';
import { queryKeys } from './queries';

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
const JOIN_TIMEOUT_MS = 15_000;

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
        gamesApi
          .getRealtimeToken()
          .then(({ token }) => {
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

export interface PendingJoinMetadata {
  gameId: string;
  teamId: string;
  teamName: string;
  gameName: string;
}

interface PendingJoinEntry extends PendingJoinMetadata {
  timerId: number;
}

type BufferedJoinResult =
  | { type: 'succeeded' }
  | { type: 'failed'; message: string };

export interface UseRealtimeOptions {
  enabled: boolean;
  /** Override the transport factory (useful for tests or swapping providers). */
  createTransport?: () => RealtimeTransport;
  /** Override join timeout duration in milliseconds (defaults to 15s). */
  joinTimeoutMs?: number;
}

/**
 * Connects the realtime transport and integrates join-result socket events with
 * TanStack Query: invalidates `['games']`, shows toasts, and clears pending
 * "Joining…" state for the correlated `requestId`.
 */
export function useRealtime({
  enabled,
  createTransport,
  joinTimeoutMs = JOIN_TIMEOUT_MS,
}: UseRealtimeOptions) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RealtimeStatus>('disconnected');
  const [pendingJoinsByGame, setPendingJoinsByGame] = useState<Record<string, string>>({});

  const pendingByRequestRef = useRef<Map<string, PendingJoinEntry>>(new Map());
  // Buffers socket results that arrive before the 202 HTTP body finishes parsing.
  const bufferedResultsRef = useRef<Map<string, BufferedJoinResult>>(new Map());

  const clearPendingJoin = useCallback((gameId: string) => {
    setPendingJoinsByGame((prev) => {
      if (!(gameId in prev)) return prev;
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
  }, []);

  const startPendingJoin = useCallback((gameId: string, teamId: string) => {
    setPendingJoinsByGame((prev) => ({ ...prev, [gameId]: teamId }));
  }, []);

  const settleJoinResult = useCallback(
    (requestId: string, result: BufferedJoinResult) => {
      const entry = pendingByRequestRef.current.get(requestId);
      if (!entry) {
        bufferedResultsRef.current.set(requestId, result);
        window.setTimeout(() => {
          bufferedResultsRef.current.delete(requestId);
        }, joinTimeoutMs);
        return;
      }

      window.clearTimeout(entry.timerId);
      pendingByRequestRef.current.delete(requestId);
      clearPendingJoin(entry.gameId);

      if (result.type === 'succeeded') {
        toast.success(`Joined ${entry.teamName}`, {
          description: entry.gameName,
        });
      } else {
        toast.error(result.message || 'Could not join team');
      }

      void queryClient.invalidateQueries({ queryKey: queryKeys.games });
    },
    [clearPendingJoin, joinTimeoutMs, queryClient],
  );

  const registerJoinRequest = useCallback(
    (requestId: string, meta: PendingJoinMetadata) => {
      const timerId = window.setTimeout(() => {
        const entry = pendingByRequestRef.current.get(requestId);
        if (!entry) return;
        pendingByRequestRef.current.delete(requestId);
        clearPendingJoin(entry.gameId);
        toast.error('Join request timed out', {
          description: "We didn't get a confirmation in time. Refreshing games to check your spot.",
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.games });
      }, joinTimeoutMs);

      pendingByRequestRef.current.set(requestId, { ...meta, timerId });

      // Apply immediately if the socket event already arrived while parsing the 202 body.
      const buffered = bufferedResultsRef.current.get(requestId);
      if (buffered) {
        bufferedResultsRef.current.delete(requestId);
        settleJoinResult(requestId, buffered);
      }
    },
    [clearPendingJoin, joinTimeoutMs, queryClient, settleJoinResult],
  );

  // Clear pending timers on unmount.
  useEffect(() => {
    const pendingMap = pendingByRequestRef.current;
    return () => {
      for (const entry of pendingMap.values()) {
        window.clearTimeout(entry.timerId);
      }
      pendingMap.clear();
    };
  }, []);

  const settleRef = useRef(settleJoinResult);
  settleRef.current = settleJoinResult;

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
      settleRef.current(payload.requestId, { type: 'succeeded' });
    });
    const offFailed = transport.on(SOCKET_EVENTS.joinFailed, (payload) => {
      settleRef.current(payload.requestId, {
        type: 'failed',
        message: payload.message,
      });
    });

    transport.connect();

    return () => {
      offSucceeded();
      offFailed();
      offStatus();
      transport.disconnect();
    };
  }, [enabled, createTransport]);

  return {
    status,
    pendingJoinsByGame,
    startPendingJoin,
    registerJoinRequest,
    clearPendingJoin,
  };
}
