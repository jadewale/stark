import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiConflictResponse, ApiCookieAuth, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { User } from 'better-auth';
import { CurrentUser, SessionGuard } from '../auth/guards';
import { GameViewDto } from './games.dto';
import { GamesService } from './games.service';

@ApiTags('games')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(SessionGuard)
@Controller('games')
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @Get()
  @ApiOkResponse({ type: [GameViewDto], description: 'Upcoming games, soonest first, with the current user\'s team' })
  list(@CurrentUser() user: User): Promise<GameViewDto[]> {
    return this.games.listUpcoming(user.id);
  }

  @Post(':gameId/teams/:teamId/join')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Joined' })
  @ApiNotFoundResponse({ description: 'Team not found in this game' })
  @ApiConflictResponse({ description: 'Team is full, game has started, or you are already on a team in this game' })
  join(
    @CurrentUser() user: User,
    @Param('gameId', ParseUUIDPipe) gameId: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
  ): Promise<void> {
    return this.games.join(user.id, gameId, teamId);
  }

  @Delete(':gameId/membership')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Left the game (no-op if not on a team)' })
  leave(@CurrentUser() user: User, @Param('gameId', ParseUUIDPipe) gameId: string): Promise<void> {
    return this.games.leave(user.id, gameId);
  }
}
