import { Module } from '@nestjs/common';
import { SessionGuard } from '../auth/guards';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';
import { DrizzlePlayerGamesRepository, PLAYER_GAMES_REPOSITORY } from './player-games.repository';

@Module({
  controllers: [GamesController],
  providers: [GamesService, SessionGuard, { provide: PLAYER_GAMES_REPOSITORY, useClass: DrizzlePlayerGamesRepository }],
})
export class GamesModule {}
