import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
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
import { RequestTeamOfTheWeekDto, TeamOfTheWeekDto, TeamOfTheWeekRequestedDto, WeekQueryDto } from './team-of-the-week.dto';
import { TeamOfTheWeekService } from './team-of-the-week.service';

@ApiTags('admin: team of the week')
@ApiSecurity('admin-key')
@ApiUnauthorizedResponse({ description: 'Missing or wrong x-admin-key header.' })
@UseGuards(AdminKeyGuard)
@Controller('admin/team-of-the-week')
export class AdminTeamOfTheWeekController {
  constructor(private readonly totw: TeamOfTheWeekService) {}

  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Queue the AI Team of the Week for a week',
    description:
      'Sends team-of-week/requested; the Inngest job loads the week, asks the model and stores the team. A week that already has a team is skipped. Read it with GET /api/team-of-the-week?week=.',
  })
  @ApiFormOrJsonBody()
  @ApiAcceptedResponse({ type: TeamOfTheWeekRequestedDto })
  @ApiBadRequestResponse({ description: 'weekStart is not a Monday as YYYY-MM-DD.' })
  request(@Body() dto: RequestTeamOfTheWeekDto) {
    return this.totw.request(dto.weekStart);
  }
}

@ApiTags('team of the week')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(SessionGuard)
@Controller('team-of-the-week')
export class TeamOfTheWeekController {
  constructor(private readonly totw: TeamOfTheWeekService) {}

  @Get('latest')
  @ApiOperation({ summary: 'The most recent Team of the Week' })
  @ApiOkResponse({ type: TeamOfTheWeekDto })
  @ApiNotFoundResponse({ description: 'None picked yet.' })
  latest() {
    return this.totw.latest();
  }

  @Get()
  @ApiOperation({ summary: 'The Team of the Week for one week' })
  @ApiOkResponse({ type: TeamOfTheWeekDto })
  @ApiBadRequestResponse({ description: 'week is not a Monday as YYYY-MM-DD.' })
  @ApiNotFoundResponse({ description: 'No team for that week.' })
  forWeek(@Query() query: WeekQueryDto) {
    return this.totw.forWeek(query.week);
  }
}
