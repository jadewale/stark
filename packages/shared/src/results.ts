// Match results: posted by the admin after a game ends, read by signed-in players.
import type { GameFormat } from './games';

/** Upper bound on goals, assists and a team's score, so a typo can't store 300. */
export const MAX_GOALS = 99;

export type TeamOutcome = 'win' | 'draw' | 'loss';

export interface TeamScore {
  teamId: string;
  name: string;
  /** A JerseyColor key. */
  jerseyColor: string;
  goals: number;
  /** Highest score wins; a shared highest score is a draw for those teams. */
  outcome: TeamOutcome;
}

/** One player's line for one game. Defaults are 0 and false. */
export interface PlayerMatchStats {
  userId: string;
  name: string;
  teamId: string;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  /** Man of the match. At most one player per game. */
  motm: boolean;
}

/** GET /api/games/:id/result and the response of PUT /api/admin/games/:id/result. */
export interface GameResult {
  gameId: string;
  gameName: string;
  format: GameFormat;
  /** ISO 8601 */
  startsAt: string;
  /** Every team in the game, highest score first. */
  scores: TeamScore[];
  notes: string | null;
  /** Free text: admin calls carry an API key, not a user. */
  postedBy: string | null;
  /** ISO 8601, the last time the result was posted or changed. */
  postedAt: string;
  /** Players with stats recorded, most goals first. */
  playerStats: PlayerMatchStats[];
}

/** Ranks scores into outcomes: the highest score wins, a shared highest score draws, the rest lose. */
export function outcomesFor(goals: number[]): TeamOutcome[] {
  const top = Math.max(...goals);
  const leaders = goals.filter((g) => g === top).length;
  return goals.map((g) => (g < top ? 'loss' : leaders > 1 ? 'draw' : 'win'));
}
