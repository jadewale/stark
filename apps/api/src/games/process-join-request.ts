import { EVENTS, type EventPayloads, type JoinFailureReason, SOCKET_EVENTS } from '@stark/shared';
import { eventType, staticSchema } from 'inngest';
import { inngest } from '../inngest/client';
import type { UserNotifier } from '../realtime/user-notifier';
import type { JoinOutcome, PlayerGamesRepository } from './player-games.repository';

type Deps = { games: PlayerGamesRepository; notifier: UserNotifier };
let deps: Deps | undefined;

/**
 * Inngest functions are plain module values, created before Nest boots, so GamesModule hands this one
 * its Nest-built dependencies at startup.
 */
export function provideJoinRequestDeps(d: Deps) {
  deps = d;
}

const FAILURES: Record<Exclude<JoinOutcome, 'joined'>, { reason: JoinFailureReason; message: string }> = {
  team_not_found: { reason: 'game_not_available', message: 'Game not available' },
  game_started: { reason: 'game_not_available', message: 'Game not available' },
  team_full: { reason: 'team_full', message: 'Game not available' },
  already_on_team: { reason: 'already_joined', message: 'You are already on a team in this game' },
};

const joinRequested = eventType(EVENTS.gameJoinRequested, {
  schema: staticSchema<EventPayloads[typeof EVENTS.gameJoinRequested]>(),
});

/**
 * One join per game at a time. Inngest's concurrency limit applies to executing steps, so the whole
 * capacity check and insert is a single step; the repository's row lock stays as the final guard.
 * Business failures notify the player and return normally (no retry). Anything else throws and retries.
 */
export const processJoinRequest = inngest.createFunction(
  { id: 'process-join-request', triggers: [joinRequested], concurrency: { limit: 1, key: 'event.data.gameId' } },
  async ({ event, step }) => {
    if (!deps) throw new Error('process-join-request ran before GamesModule provided its dependencies');
    const { games, notifier } = deps;
    const { requestId, userId, gameId, teamId } = event.data;

    const outcome = await step.run('join-team', () => games.join(userId, gameId, teamId));

    await step.run('notify-player', () => {
      if (outcome === 'joined') notifier.notify(userId, SOCKET_EVENTS.joinSucceeded, { requestId, gameId, teamId });
      else notifier.notify(userId, SOCKET_EVENTS.joinFailed, { requestId, gameId, teamId, ...FAILURES[outcome] });
    });

    return { outcome };
  },
);
