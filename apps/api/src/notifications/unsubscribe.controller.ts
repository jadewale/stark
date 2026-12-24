import { Controller, Get, Query, Redirect } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiSeeOtherResponse, ApiTags } from '@nestjs/swagger';
import { config } from '../config';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Controller('notifications')
export class UnsubscribeController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('unsubscribe')
  @Redirect()
  @ApiOperation({ summary: 'Turn off new-games emails from the link in a digest', description: 'Redirects to the web app\'s /unsubscribed page.' })
  @ApiQuery({ name: 'token', description: 'The signed token from the email link.' })
  @ApiSeeOtherResponse({ description: 'To /unsubscribed, or /unsubscribed?status=invalid for a bad token.' })
  async unsubscribe(@Query('token') token?: string) {
    const ok = await this.notifications.unsubscribe(token);
    return { url: `${config.webUrl}/unsubscribed${ok ? '' : '?status=invalid'}`, statusCode: 303 };
  }
}
