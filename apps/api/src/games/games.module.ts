import { Inject, Module, OnModuleInit } from '@nestjs/common';
import { SessionGuard } from '../auth/guards';
import { LoggingUserNotifier } from '../realtime/logging-user-notifier';
import { USER_NOTIFIER, type UserNotifier } from '../realtime/user-notifier';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';
import { DrizzlePlayerGamesRepository, PLAYER_GAMES_REPOSITORY, type PlayerGamesRepository } from './player-games.repository';
import { provideJoinRequestDeps } from './process-join-request';

@Module({
  controllers: [GamesController],
  providers: [
    GamesService,
    SessionGuard,
    { provide: PLAYER_GAMES_REPOSITORY, useClass: DrizzlePlayerGamesRepository },
    // Swap for `imports: [RealtimeModule]` once it lands; it exports USER_NOTIFIER bound to socket.io.
    { provide: USER_NOTIFIER, useClass: LoggingUserNotifier },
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
