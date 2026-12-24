import { Body, Controller, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminKeyGuard, SessionGuard } from '../auth/guards';
import { ApiFormOrJsonBody } from '../swagger-forms';
import { GameResultDto, PlayerMatchStatsDto, PlayerStatsDto, PostResultDto } from './results.dto';
import { ResultsService } from './results.service';

const NOT_ENDED = "Game hasn't ended: results and stats open at the game's endsAt.";

@ApiTags('admin: results')
@ApiSecurity('admin-key')
@ApiUnauthorizedResponse({ description: 'Missing or wrong x-admin-key header.' })
@UseGuards(AdminKeyGuard)
@Controller('admin/games/:id')
export class AdminResultsController {
  constructor(private readonly results: ResultsService) {}

  @Put('result')
  @ApiOperation({
    summary: "Post or replace a game's result",
    description: "Goals are keyed by the team's jersey colour (redGoals, blueGoals, ...). Fill one per team in the game.",
  })
  @ApiFormOrJsonBody()
  @ApiOkResponse({ type: GameResultDto })
  @ApiBadRequestResponse({ description: 'A team in the game has no goals, or a colour not in the game has some.' })
  @ApiNotFoundResponse({ description: 'Game not found.' })
  @ApiConflictResponse({ description: NOT_ENDED })
  postResult(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PostResultDto) {
    return this.results.postResult(id, dto);
  }

  @Put('players/:userId/stats')
  @ApiOperation({ summary: "Set one player's stats for a game", description: 'Replaces the whole line: blank fields become 0 / false.' })
  @ApiFormOrJsonBody()
  @ApiOkResponse({ type: PlayerMatchStatsDto })
  @ApiNotFoundResponse({ description: "Game not found, or the player isn't on a team in it." })
  @ApiConflictResponse({ description: NOT_ENDED })
  saveStats(@Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string, @Body() dto: PlayerStatsDto) {
    return this.results.saveStats(id, userId, dto);
  }
}

@ApiTags('games')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(SessionGuard)
@Controller('games/:id/result')
export class ResultsController {
  constructor(private readonly results: ResultsService) {}

  @Get()
  @ApiOperation({ summary: "A game's result, with player stats" })
  @ApiOkResponse({ type: GameResultDto })
  @ApiNotFoundResponse({ description: 'Game not found, or no result posted yet.' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.results.getResult(id);
  }
}
