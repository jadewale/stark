import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { User } from 'better-auth';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CurrentUser, SessionGuard } from '../auth/guards';
import { ApiFormOrJsonBody } from '../swagger-forms';
import { McpTokensService } from './mcp-tokens.service';

export class CreateMcpTokenDto {
  @ApiProperty({ example: 'Claude Desktop', maxLength: 60, description: 'A label so you can tell your tokens apart.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

export class McpTokenDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Claude Desktop' }) name!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ nullable: true, type: Date, description: 'Last MCP request made with it.' }) lastUsedAt!: Date | null;
}

export class IssuedMcpTokenDto extends McpTokenDto {
  @ApiProperty({ example: 'stark_mcp_…', description: 'Shown once. Send it as Authorization: Bearer <token>.' })
  token!: string;
}

@ApiTags('me: MCP tokens')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(SessionGuard)
@Controller('me/mcp-tokens')
export class McpTokensController {
  constructor(private readonly tokens: McpTokensService) {}

  @Post()
  @ApiOperation({ summary: 'Create a personal access token for the MCP server', description: 'The token is in this response only.' })
  @ApiFormOrJsonBody()
  @ApiCreatedResponse({ type: IssuedMcpTokenDto })
  create(@CurrentUser() user: User, @Body() dto: CreateMcpTokenDto): Promise<IssuedMcpTokenDto> {
    return this.tokens.issue(user.id, dto.name);
  }

  @Get()
  @ApiOperation({ summary: 'Your MCP tokens, newest first (without the tokens themselves)' })
  @ApiOkResponse({ type: [McpTokenDto] })
  list(@CurrentUser() user: User): Promise<McpTokenDto[]> {
    return this.tokens.list(user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke a token' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  revoke(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.tokens.revoke(user.id, id);
  }
}
