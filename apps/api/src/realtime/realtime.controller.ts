import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiProperty, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { RealtimeTokenResponse } from '@stark/shared';
import { CurrentUser, SessionGuard } from '../auth/guards';
import { RealtimeTokenService } from './realtime-token.service';

class RealtimeTokenDto implements RealtimeTokenResponse {
  @ApiProperty({ description: 'Pass as socket.io `auth: { token }`.' })
  token!: string;

  @ApiProperty({ description: 'ISO time, 5 minutes after issue. Fetch a new token to reconnect after this.' })
  expiresAt!: string;
}

@ApiTags('realtime')
@Controller('realtime')
export class RealtimeController {
  constructor(private readonly tokens: RealtimeTokenService) {}

  @Get('token')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'Get a short-lived token for opening the realtime socket' })
  @ApiOkResponse({ type: RealtimeTokenDto })
  @ApiUnauthorizedResponse({ description: 'Not signed in.' })
  token(@CurrentUser() user: { id: string }): RealtimeTokenDto {
    return this.tokens.issue(user.id);
  }
}
