import { Module } from '@nestjs/common';
import { SessionGuard } from '../auth/guards';
import { config } from '../config';
import { CloudinaryImageStorage } from '../images/cloudinary-image-storage';
import { IMAGE_STORAGE } from '../images/image-storage';
import { PlayersController } from './players.controller';
import { DrizzlePlayersRepository, PLAYERS_REPOSITORY } from './players.repository';
import { PlayersService } from './players.service';

/** Player profiles, star ratings and avatars, for signed-in players. */
@Module({
  controllers: [PlayersController],
  exports: [PlayersService, PLAYERS_REPOSITORY],
  providers: [
    PlayersService,
    SessionGuard,
    { provide: PLAYERS_REPOSITORY, useClass: DrizzlePlayersRepository },
    { provide: IMAGE_STORAGE, useFactory: () => new CloudinaryImageStorage(config.cloudinary) },
  ],
})
export class PlayersModule {}
