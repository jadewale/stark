import type { GameView } from '@stark/shared';
import type { JoinOutcome, PlayerGamesRepository } from '../../src/games/player-games.repository';

/** In-memory PlayerGamesRepository: set `joinOutcome` and `games`, then read `calls`. */
export class FakePlayerGamesRepository implements PlayerGamesRepository {
  games: GameView[] = [];
  joinOutcome: JoinOutcome = 'joined';
  calls: { method: keyof PlayerGamesRepository; args: string[] }[] = [];

  async listUpcoming(userId: string) {
    this.calls.push({ method: 'listUpcoming', args: [userId] });
    return this.games;
  }

  async join(userId: string, gameId: string, teamId: string) {
    this.calls.push({ method: 'join', args: [userId, gameId, teamId] });
    return this.joinOutcome;
  }

  async leave(userId: string, gameId: string) {
    this.calls.push({ method: 'leave', args: [userId, gameId] });
  }
}
