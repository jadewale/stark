import { Inject, Module, OnModuleInit } from '@nestjs/common';
import { AdminKeyGuard, SessionGuard } from '../auth/guards';
import { PlayersModule } from '../players/players.module';
import { PLAYERS_REPOSITORY, type PlayersRepository } from '../players/players.repository';
import { OpenAITeamSelector } from './openai-team-selector';
import { AdminTeamOfTheWeekController, TeamOfTheWeekController } from './team-of-the-week.controller';
import { provideTeamOfTheWeekDeps } from './team-of-the-week.function';
import {
  DrizzleTeamOfTheWeekRepository,
  TEAM_OF_THE_WEEK_REPOSITORY,
  type TeamOfTheWeekRepository,
} from './team-of-the-week.repository';
import { TeamOfTheWeekService } from './team-of-the-week.service';
import { TEAM_SELECTOR, type TeamSelector } from './team-selector';

@Module({
  imports: [PlayersModule],
  controllers: [AdminTeamOfTheWeekController, TeamOfTheWeekController],
  providers: [
    TeamOfTheWeekService,
    AdminKeyGuard,
    SessionGuard,
    { provide: TEAM_OF_THE_WEEK_REPOSITORY, useClass: DrizzleTeamOfTheWeekRepository },
    { provide: TEAM_SELECTOR, useFactory: () => new OpenAITeamSelector() },
  ],
})
export class TeamOfTheWeekModule implements OnModuleInit {
  constructor(
    @Inject(TEAM_OF_THE_WEEK_REPOSITORY) private readonly repo: TeamOfTheWeekRepository,
    @Inject(PLAYERS_REPOSITORY) private readonly ratings: PlayersRepository,
    @Inject(TEAM_SELECTOR) private readonly selector: TeamSelector,
  ) {}

  onModuleInit() {
    provideTeamOfTheWeekDeps({ repo: this.repo, ratings: this.ratings, selector: this.selector });
  }
}
