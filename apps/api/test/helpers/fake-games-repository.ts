import { randomUUID } from 'node:crypto';
import type {
  GameChanges,
  GameWithMembers,
  GamesRepository,
  LockedGame,
  NewGame,
  NewTeam,
} from '../../src/admin/games.repository';
import type { Game } from '../../src/db/schema';

/** A Postgres error as Drizzle surfaces it: the driver error sits in `cause`. */
export function pgViolation(code: string, constraint?: string) {
  return Object.assign(new Error('Failed query'), { cause: Object.assign(new Error('pg'), { code, constraint }) });
}

/** In-memory GamesRepository. Set `failWith` to make the next write throw, like a constraint violation. */
export class FakeGamesRepository implements GamesRepository {
  games = new Map<string, GameWithMembers>();
  failWith?: unknown;
  clash?: Pick<Game, 'id' | 'name' | 'startsAt'>;
  clashLookups: { startsAt: Date; excludeId?: string }[] = [];

  private takeFailure() {
    const e = this.failWith;
    this.failWith = undefined;
    if (e) throw e;
  }

  async createWithTeams(game: NewGame, teams: NewTeam[]) {
    this.takeFailure();
    const id = randomUUID();
    const now = new Date();
    this.games.set(id, {
      ...game,
      id,
      createdAt: now,
      updatedAt: now,
      teams: teams.map((t) => ({ ...t, id: randomUUID(), gameId: id, createdAt: now, updatedAt: now, members: [] })),
    });
    return id;
  }

  async list() {
    return [...this.games.values()].map((g) => ({ ...g, teams: g.teams.map((t) => ({ ...t, memberCount: t.members.length })) }));
  }

  async get(id: string) {
    return this.games.get(id);
  }

  async update(id: string, decide: (game: LockedGame) => GameChanges) {
    const game = this.games.get(id);
    if (!game) return false;
    const fullest = [...game.teams].sort((a, b) => b.members.length - a.members.length)[0];
    const changes = decide({ ...game, fullestTeam: fullest?.members.length ? { name: fullest.name, members: fullest.members.length } : undefined });
    this.takeFailure();
    for (const [k, v] of Object.entries(changes)) if (v !== undefined) Object.assign(game, { [k]: v });
    return true;
  }

  async delete(id: string) {
    return this.games.delete(id);
  }

  async findStartClash(startsAt: Date, excludeId?: string) {
    this.clashLookups.push({ startsAt, excludeId });
    return this.clash;
  }
}
