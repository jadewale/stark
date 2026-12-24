import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { SessionGuard } from '../auth/guards';
import { GamesModule } from '../games/games.module';
import { PlayersModule } from '../players/players.module';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpController } from './mcp.controller';
import { DrizzleMcpTokensRepository, MCP_TOKENS_REPOSITORY } from './mcp-tokens.repository';
import { McpTokensController } from './mcp-tokens.controller';
import { McpTokensService } from './mcp-tokens.service';
import { McpTools } from './mcp-tools';

/** The MCP server at /api/mcp, and the personal access tokens players use with it. */
@Module({
  imports: [AdminModule, GamesModule, PlayersModule],
  controllers: [McpController, McpTokensController],
  providers: [
    McpTools,
    McpAuthGuard,
    McpTokensService,
    SessionGuard,
    { provide: MCP_TOKENS_REPOSITORY, useClass: DrizzleMcpTokensRepository },
  ],
})
export class McpModule {}
