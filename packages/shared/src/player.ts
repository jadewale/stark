// What a signed-in player sees: GET /api/games.
import type { GameFormat } from './games';

export interface TeamView {
  id: string;
  name: string;
  jerseyColor: string;
  memberCount: number;
}

export interface GameView {
  id: string;
  name: string;
  format: GameFormat;
  maxSquadSize: number;
  /** ISO 8601 */
  startsAt: string;
  /** ISO 8601 */
  endsAt: string;
  teams: TeamView[];
  /** The team the current user is on in this game, or null. */
  myTeamId: string | null;
}
