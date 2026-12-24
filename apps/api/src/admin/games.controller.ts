import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminKeyGuard } from '../auth/guards';
import { ApiFormOrJsonBody } from '../swagger-forms';
import { CreateGameBodyPipe } from './create-game-body.pipe';
import { CreateGameDto, CreateGameForm, GameDetailDto, GameSummaryDto, UpdateGameDto } from './games.dto';
import { GamesService } from './games.service';

/** An interface, not the class, so the global ValidationPipe leaves the body to CreateGameBodyPipe. */
interface CreateGameCommand extends CreateGameDto {}

const SLOT_CLASH = 'Another game starts within 2 hours of this slot. The body names the conflicting game.';

@ApiTags('admin: games')
@ApiSecurity('admin-key')
@ApiUnauthorizedResponse({ description: 'Missing or wrong x-admin-key header.' })
@UseGuards(AdminKeyGuard)
@Controller('admin/games')
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a game and its teams',
    description: 'As a form, teams are numbered slots (team1Name, team1JerseyColor, ...). As JSON, a teams array.',
  })
  @ApiFormOrJsonBody(CreateGameForm)
  @ApiBody({
    type: CreateGameDto,
    examples: {
      fiveASide: {
        summary: '5-a-side, two teams',
        value: {
          name: 'Thursday night 5s',
          format: 'five_a_side',
          startsAt: '2027-01-14T19:00:00.000Z',
          endsAt: '2027-01-14T20:00:00.000Z',
          maxSquadSize: 7,
          teams: [
            { name: 'Red Lions', jerseyColor: 'red' },
            { name: 'Blue Sharks', jerseyColor: 'blue' },
          ],
        },
      },
      elevenASide: {
        summary: '11-a-side, two teams',
        value: {
          name: 'Sunday league friendly',
          format: 'eleven_a_side',
          startsAt: '2027-01-17T10:00:00.000Z',
          endsAt: '2027-01-17T11:45:00.000Z',
          maxSquadSize: 16,
          teams: [
            { name: 'Whites', jerseyColor: 'white' },
            { name: 'Greens', jerseyColor: 'green' },
          ],
        },
      },
    },
  })
  @ApiCreatedResponse({ type: GameDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid body, e.g. maxSquadSize below players per side or a slot in the past.' })
  @ApiConflictResponse({ description: `${SLOT_CLASH} Also when two teams share a name or colour.` })
  create(@Body(CreateGameBodyPipe) dto: CreateGameCommand) {
    return this.games.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List games: upcoming soonest first, then past games' })
  @ApiOkResponse({ type: [GameSummaryDto] })
  list() {
    return this.games.list();
  }

  @Get(':id')
  @ApiOperation({ summary: 'A game with its teams, members and fill counts' })
  @ApiOkResponse({ type: GameDetailDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.games.get(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename, reschedule or resize a game', description: 'Format and teams are fixed once created.' })
  @ApiFormOrJsonBody()
  @ApiBody({ type: UpdateGameDto })
  @ApiOkResponse({ type: GameDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid body, e.g. endsAt not after startsAt.' })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: `${SLOT_CLASH} Also when maxSquadSize is below a team's current member count.` })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGameDto) {
    return this.games.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a game, its teams and memberships' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.games.remove(id);
  }
}
