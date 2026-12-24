import { Module } from '@nestjs/common';
import { SessionGuard } from '../auth/guards';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';

@Module({ controllers: [GamesController], providers: [GamesService, SessionGuard] })
export class GamesModule {}
