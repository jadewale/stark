import { Module } from '@nestjs/common';
import { AdminKeyGuard } from '../auth/guards';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';

/** Admin API, used from Swagger with the x-admin-key header. */
@Module({
  controllers: [GamesController],
  providers: [GamesService, AdminKeyGuard],
})
export class AdminModule {}
