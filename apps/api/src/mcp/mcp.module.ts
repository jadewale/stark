import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { SessionGuard } from '../auth/guards';
import { GamesModule } from '../games/games.module';
import { DrizzlePlayersRepository, PLAYERS_REPOSITORY } from '../players/players.repository';
import { PlayersService } from '../players/players.service';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpController } from './mcp.controller';
import { DrizzleMcpTokensRepository, MCP_TOKENS_REPOSITORY } from './mcp-tokens.repository';
import { McpTokensController } from './mcp-tokens.controller';
import { McpTokensService } from './mcp-tokens.service';
import { McpTools } from './mcp-tools';

/** The MCP server at /api/mcp, and the personal access tokens players use with it. */
@Module({
  imports: [AdminModule, GamesModule],
  controllers: [McpController, McpTokensController],
  providers: [
    McpTools,
    McpAuthGuard,
    McpTokensService,
    PlayersService,
    SessionGuard,
    { provide: MCP_TOKENS_REPOSITORY, useClass: DrizzleMcpTokensRepository },
    { provide: PLAYERS_REPOSITORY, useClass: DrizzlePlayersRepository },
  ],
})
export class McpModule {}
