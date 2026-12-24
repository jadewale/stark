import { Module } from '@nestjs/common';
import { AdminKeyGuard } from '../auth/guards';
import { GamesController } from './games.controller';
import { DrizzleGamesRepository, GAMES_REPOSITORY } from './games.repository';
import { GamesService } from './games.service';

/** Admin API, used from Swagger with the x-admin-key header. */
@Module({
  controllers: [GamesController],
  exports: [GamesService],
  providers: [GamesService, AdminKeyGuard, { provide: GAMES_REPOSITORY, useClass: DrizzleGamesRepository }],
})
export class AdminModule {}
