import type { SocketPayloads } from '@stark/shared';

/**
 * Sends a real-time message to one user (all their open tabs). Implemented with socket.io
 * (SocketIoUserNotifier in this folder); swap the provider by binding another class to USER_NOTIFIER.
 */
export interface UserNotifier {
  notify<E extends keyof SocketPayloads>(userId: string, event: E, payload: SocketPayloads[E]): void;
}

/** Nest injection token for UserNotifier. */
export const USER_NOTIFIER = Symbol('USER_NOTIFIER');
