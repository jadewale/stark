import type {
  GameForResult,
  NewResult,
  ResultsRepository,
  StatsInput,
  StoredPlayerStats,
  StoredResult,
} from '../../src/results/results.repository';

/** In-memory ResultsRepository. Add games to `games` and members to `members` (gameId -> userId -> teamId). */
export class FakeResultsRepository implements ResultsRepository {
  games = new Map<string, GameForResult>();
  members = new Map<string, Map<string, { teamId: string; name: string }>>();
  results = new Map<string, StoredResult>();
  stats = new Map<string, Map<string, StatsInput>>();
  failWith?: unknown;

  async findGame(gameId: string) {
    return this.games.get(gameId);
  }

  async saveResult(gameId: string, result: NewResult) {
    const teams = this.games.get(gameId)!.teams;
    this.results.set(gameId, {
      postedBy: result.postedBy,
      notes: result.notes,
      postedAt: new Date(),
      scores: result.scores.map((s) => {
        const team = teams.find((t) => t.id === s.teamId)!;
        return { teamId: s.teamId, name: team.name, jerseyColor: team.jerseyColor, goals: s.goals };
      }),
    });
  }

  async getResult(gameId: string) {
    return this.results.get(gameId);
  }

  async saveStats(gameId: string, userId: string, stats: StatsInput) {
    if (this.failWith) throw this.failWith;
    if (!this.members.get(gameId)?.has(userId)) return 'not_member' as const;
    const game = this.stats.get(gameId) ?? new Map<string, StatsInput>();
    if (stats.motm) for (const s of game.values()) s.motm = false;
    game.set(userId, { ...stats });
    this.stats.set(gameId, game);
    return 'saved' as const;
  }

  async listStats(gameId: string): Promise<StoredPlayerStats[]> {
    const members = this.members.get(gameId);
    return [...(this.stats.get(gameId) ?? new Map<string, StatsInput>()).entries()]
      .map(([userId, s]) => ({ ...s, userId, ...members!.get(userId)! }))
      .sort((a, b) => b.goals - a.goals);
  }
}
