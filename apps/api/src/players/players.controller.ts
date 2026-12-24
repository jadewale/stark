import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AttributeKey } from '@stark/shared';
import { CurrentUser, SessionGuard } from '../auth/guards';
import { ApiFormOrJsonBody } from '../swagger-forms';
import { ParseAttributeKeyPipe } from './attribute-key.pipe';
import {
  attributeKeyProperty,
  AttributeRatingDto,
  AvatarUploadSignatureDto,
  PlayerProfileDto,
  RateAttributeDto,
  SetAvatarDto,
} from './players.dto';
import { PlayersService } from './players.service';

type Me = { id: string };
const KeyParam = () => ApiParam({ name: 'key', ...attributeKeyProperty, description: 'An attribute key from ATTRIBUTE_CATEGORIES.' });
const BAD_KEY = 'Unknown attribute key, or an id that is not a UUID.';

@ApiTags('players')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: 'Not signed in.' })
@UseGuards(SessionGuard)
@Controller('players')
export class PlayersController {
  constructor(private readonly players: PlayersService) {}

  // /me routes come before /:id so "me" is never parsed as an id.
  @Get('me')
  @ApiOperation({ summary: 'Your profile: picture, overall, category and attribute averages' })
  @ApiOkResponse({ type: PlayerProfileDto })
  me(@CurrentUser() me: Me) {
    return this.players.profile(me.id, me.id);
  }

  @Delete('me/notes/:ratingId')
  @HttpCode(204)
  @ApiOperation({ summary: "Clear the note on a rating of you. The rater's stars stay." })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({ description: 'The rating is about another player.' })
  @ApiNotFoundResponse({ description: 'No such rating.' })
  clearNote(@CurrentUser() me: Me, @Param('ratingId', ParseUUIDPipe) ratingId: string) {
    return this.players.clearNote(me.id, ratingId);
  }

  @Post('me/avatar/signature')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Sign a direct avatar upload',
    description: 'POST the file with every `fields` entry to `uploadUrl`, then send the returned secure_url to PUT /api/players/me/avatar.',
  })
  @ApiOkResponse({ type: AvatarUploadSignatureDto })
  avatarSignature(@CurrentUser() me: Me) {
    return this.players.avatarSignature(me.id);
  }

  @Put('me/avatar')
  @ApiOperation({ summary: 'Set your picture to the avatar you just uploaded' })
  @ApiFormOrJsonBody()
  @ApiBody({ type: SetAvatarDto })
  @ApiOkResponse({ type: PlayerProfileDto })
  @ApiBadRequestResponse({ description: 'The URL is not your avatar in our Cloudinary folder.' })
  setAvatar(@CurrentUser() me: Me, @Body() dto: SetAvatarDto) {
    return this.players.setAvatar(me.id, dto.url);
  }

  @Get(':id')
  @ApiOperation({ summary: "A player's profile" })
  @ApiOkResponse({ type: PlayerProfileDto })
  @ApiNotFoundResponse()
  profile(@CurrentUser() me: Me, @Param('id', ParseUUIDPipe) id: string) {
    return this.players.profile(me.id, id);
  }

  @Get(':id/attributes/:key/ratings')
  @KeyParam()
  @ApiOperation({ summary: "Everyone's ratings and notes for one attribute, most recent first" })
  @ApiOkResponse({ type: [AttributeRatingDto] })
  @ApiBadRequestResponse({ description: BAD_KEY })
  @ApiNotFoundResponse()
  ratings(@Param('id', ParseUUIDPipe) id: string, @Param('key', ParseAttributeKeyPipe) key: AttributeKey) {
    return this.players.ratings(id, key);
  }

  @Put(':id/ratings/:key')
  @KeyParam()
  @ApiOperation({ summary: 'Rate an attribute (yourself or another player). Replaces your earlier rating.' })
  @ApiFormOrJsonBody()
  @ApiBody({ type: RateAttributeDto })
  @ApiOkResponse({ type: PlayerProfileDto, description: 'The updated profile.' })
  @ApiBadRequestResponse({ description: `${BAD_KEY} Also stars outside 1–5 or a note over 280 characters.` })
  @ApiNotFoundResponse()
  rate(
    @CurrentUser() me: Me,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('key', ParseAttributeKeyPipe) key: AttributeKey,
    @Body() dto: RateAttributeDto,
  ) {
    return this.players.rate(me.id, id, key, dto);
  }

  @Delete(':id/ratings/:key')
  @KeyParam()
  @ApiOperation({ summary: 'Delete your rating of an attribute. Succeeds even if you had none.' })
  @ApiOkResponse({ type: PlayerProfileDto, description: 'The updated profile.' })
  @ApiBadRequestResponse({ description: BAD_KEY })
  @ApiNotFoundResponse()
  unrate(@CurrentUser() me: Me, @Param('id', ParseUUIDPipe) id: string, @Param('key', ParseAttributeKeyPipe) key: AttributeKey) {
    return this.players.unrate(me.id, id, key);
  }
}
