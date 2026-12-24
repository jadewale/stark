import { Inject, Module, OnModuleInit } from '@nestjs/common';
import { SessionGuard } from '../auth/guards';
import { RealtimeModule } from '../realtime/realtime.module';
import { USER_NOTIFIER, type UserNotifier } from '../realtime/user-notifier';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';
import { DrizzlePlayerGamesRepository, PLAYER_GAMES_REPOSITORY, type PlayerGamesRepository } from './player-games.repository';
import { provideJoinRequestDeps } from './process-join-request';

@Module({
  imports: [RealtimeModule],
  controllers: [GamesController],
  exports: [GamesService],
  providers: [
    GamesService,
    SessionGuard,
    { provide: PLAYER_GAMES_REPOSITORY, useClass: DrizzlePlayerGamesRepository },
  ],
})
export class GamesModule implements OnModuleInit {
  constructor(
    @Inject(PLAYER_GAMES_REPOSITORY) private readonly games: PlayerGamesRepository,
    @Inject(USER_NOTIFIER) private readonly notifier: UserNotifier,
  ) {}

  onModuleInit() {
    provideJoinRequestDeps({ games: this.games, notifier: this.notifier });
  }
}
