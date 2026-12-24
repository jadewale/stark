import { Inject, Injectable } from '@nestjs/common';
import { EVENTS, type GameView, type JoinRequestAccepted } from '@stark/shared';
import { randomUUID } from 'node:crypto';
import { sendEvent } from '../inngest/client';
import { PLAYER_GAMES_REPOSITORY, type PlayerGamesRepository } from './player-games.repository';

@Injectable()
export class GamesService {
  constructor(@Inject(PLAYER_GAMES_REPOSITORY) private readonly repo: PlayerGamesRepository) {}

  listUpcoming(userId: string): Promise<GameView[]> {
    return this.repo.listUpcoming(userId);
  }

  /** Queues the join; process-join-request decides it and tells the player over the socket. */
  async requestJoin(userId: string, gameId: string, teamId: string): Promise<JoinRequestAccepted> {
    const requestId = randomUUID();
    await sendEvent(EVENTS.gameJoinRequested, { requestId, userId, gameId, teamId });
    return { requestId, status: 'queued' };
  }

  leave(userId: string, gameId: string): Promise<void> {
    return this.repo.leave(userId, gameId);
  }
}
