// What a signed-in player sees: GET /api/games.
import type { GameFormat } from './games';

/** A player on a team, for the team lists on /games. */
export interface TeamMemberView {
  /** The player's user id: link to their profile with it. */
  id: string;
  name: string;
  /** Avatar URL: an uploaded picture, else the Google photo, else null. */
  image: string | null;
}

export interface TeamView {
  id: string;
  name: string;
  jerseyColor: string;
  memberCount: number;
  /** In the order they joined. */
  members: TeamMemberView[];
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
