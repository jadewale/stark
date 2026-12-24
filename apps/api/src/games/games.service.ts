import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { GameView } from '@stark/shared';
import { PLAYER_GAMES_REPOSITORY, type JoinOutcome, type PlayerGamesRepository } from './player-games.repository';

const JOIN_ERRORS: Record<Exclude<JoinOutcome, 'joined'>, () => Error> = {
  team_not_found: () => new NotFoundException('Team not found in this game'),
  game_started: () => new ConflictException('Game has already started'),
  team_full: () => new ConflictException('Team is full'),
  already_on_team: () => new ConflictException('You are already on a team in this game'),
};

@Injectable()
export class GamesService {
  constructor(@Inject(PLAYER_GAMES_REPOSITORY) private readonly repo: PlayerGamesRepository) {}

  listUpcoming(userId: string): Promise<GameView[]> {
    return this.repo.listUpcoming(userId);
  }

  async join(userId: string, gameId: string, teamId: string): Promise<void> {
    const outcome = await this.repo.join(userId, gameId, teamId);
    if (outcome !== 'joined') throw JOIN_ERRORS[outcome]();
  }

  leave(userId: string, gameId: string): Promise<void> {
    return this.repo.leave(userId, gameId);
  }
}
