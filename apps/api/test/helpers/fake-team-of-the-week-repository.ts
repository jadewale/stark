import type { TeamOfTheWeek } from '@stark/shared';
import type { NewTeamOfTheWeek, TeamOfTheWeekRepository, WeekData } from '../../src/team-of-the-week/team-of-the-week.repository';

/** In-memory TeamOfTheWeekRepository: set `week`, read `saved`. */
export class FakeTeamOfTheWeekRepository implements TeamOfTheWeekRepository {
  week: WeekData = { games: [], appearances: [] };
  saved = new Map<string, NewTeamOfTheWeek>();

  async weekData() {
    return this.week;
  }

  async save(team: NewTeamOfTheWeek) {
    this.saved.set(team.weekStart, team);
  }

  async find(weekStart: string): Promise<TeamOfTheWeek | undefined> {
    const t = this.saved.get(weekStart);
    if (!t) return undefined;
    return {
      ...t,
      createdAt: new Date().toISOString(),
      players: t.players.map((p) => ({ ...p, name: p.userId, image: null })),
    };
  }

  async latest() {
    const latest = [...this.saved.keys()].sort().at(-1);
    return latest ? this.find(latest) : undefined;
  }
}
