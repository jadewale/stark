import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EVENTS, previousWeekStart, type TeamOfTheWeek, type TeamOfTheWeekRequested } from '@stark/shared';
import { sendEvent } from '../inngest/client';
import { TEAM_OF_THE_WEEK_REPOSITORY, type TeamOfTheWeekRepository } from './team-of-the-week.repository';

/** Reads stored teams and queues new picks. The pick itself, and every OpenAI call, runs in the Inngest job. */
@Injectable()
export class TeamOfTheWeekService {
  constructor(@Inject(TEAM_OF_THE_WEEK_REPOSITORY) private readonly repo: TeamOfTheWeekRepository) {}

  /** Sends team-of-week/requested. The event id is per week, so Inngest drops a repeat request. */
  async request(weekStart = previousWeekStart(new Date())): Promise<TeamOfTheWeekRequested> {
    const eventId = `team-of-week-${weekStart}`;
    await sendEvent(EVENTS.teamOfWeekRequested, { weekStart }, { id: eventId });
    return { weekStart, eventId, status: 'queued' };
  }

  async latest(): Promise<TeamOfTheWeek> {
    const team = await this.repo.latest();
    if (!team) throw new NotFoundException('No Team of the Week has been picked yet');
    return team;
  }

  async forWeek(weekStart: string): Promise<TeamOfTheWeek> {
    const team = await this.repo.find(weekStart);
    if (!team) throw new NotFoundException(`No Team of the Week for the week of ${weekStart}`);
    return team;
  }
}
