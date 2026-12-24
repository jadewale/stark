import { Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminKeyGuard } from '../auth/guards';
import { DigestRequestedDto, DigestRunDto, ListDigestRunsQuery } from './notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('admin: notifications')
@ApiSecurity('admin-key')
@ApiUnauthorizedResponse({ description: 'Missing or wrong x-admin-key header.' })
@UseGuards(AdminKeyGuard)
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Post('new-games')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Send the new-games digest now',
    description:
      'Queues the same run the 3-hourly schedule does: every subscribed user gets one email listing games added since the last digest that have not started. Nothing is sent when there are none. Takes no input.',
  })
  @ApiAcceptedResponse({ type: DigestRequestedDto })
  requestDigest() {
    return this.notifications.requestDigest();
  }

  @Get('digest-runs')
  @ApiOperation({ summary: 'Recent digest runs, newest first' })
  @ApiOkResponse({ type: [DigestRunDto] })
  listRuns(@Query() query: ListDigestRunsQuery) {
    return this.notifications.listRuns(query.limit);
  }
}
