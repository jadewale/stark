import { Injectable } from '@nestjs/common';
import { McpServer, type ToolAnnotations } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { GamesService as AdminGamesService } from '../admin/games.service';
import { GamesService as PlayerGamesService } from '../games/games.service';
import { PlayersService } from '../players/players.service';
import { createGameInput, toCreateGameDto } from './create-game-input';
import type { McpPrincipal } from './principal';
import { toolError, toolResult } from './tool-results';

/** One MCP tool: its input schema and what it does. Errors thrown by `run` become tool errors. */
export interface Tool {
  name: string;
  description: string;
  input: z.ZodObject;
  annotations: ToolAnnotations;
  run(args: unknown): Promise<unknown>;
}

function tool<S extends z.ZodObject>(t: Omit<Tool, 'input' | 'run'> & { input: S; run(args: z.infer<S>): Promise<unknown> }): Tool {
  return t as Tool;
}

const none = z.object({});
const gameId = z.uuid().describe('The game id, from list_games or list_upcoming_games.');
const read: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
const write: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

/** Builds the per-request MCP server: admins get admin tools, players get player tools, never both. */
@Injectable()
export class McpTools {
  constructor(
    private readonly adminGames: AdminGamesService,
    private readonly playerGames: PlayerGamesService,
    private readonly players: PlayersService,
  ) {}

  for(principal: McpPrincipal): Tool[] {
    return principal.role === 'admin' ? this.adminTools() : this.playerTools(principal.userId);
  }

  server(principal: McpPrincipal): McpServer {
    const server = new McpServer({ name: 'stark', version: '1.0.0' });
    for (const t of this.for(principal)) {
      server.registerTool(t.name, { description: t.description, inputSchema: t.input, annotations: t.annotations }, async (args) => {
        try {
          return toolResult(await t.run(args));
        } catch (e) {
          return toolError(e);
        }
      });
    }
    return server;
  }

  private adminTools(): Tool[] {
    return [
      tool({
        name: 'list_games',
        description: 'All games with their teams and fill counts: upcoming soonest first, then past games.',
        input: none,
        annotations: read,
        run: () => this.adminGames.list(),
      }),
      tool({
        name: 'get_game',
        description: 'One game with its teams and the players on each.',
        input: z.object({ gameId }),
        annotations: read,
        run: ({ gameId }) => this.adminGames.get(gameId),
      }),
      tool({
        name: 'create_game',
        description: 'Create a game and its teams. Games must start at least 2 hours apart.',
        input: createGameInput,
        annotations: write,
        run: async (args) => this.adminGames.create(await toCreateGameDto(args)),
      }),
      tool({
        name: 'delete_game',
        description: 'Delete a game with its teams and memberships. Cannot be undone.',
        input: z.object({ gameId }),
        annotations: { ...write, destructiveHint: true, idempotentHint: true },
        run: async ({ gameId }) => {
          await this.adminGames.remove(gameId);
          return { deleted: gameId };
        },
      }),
      tool({
        name: 'list_players',
        description: 'Every Stark player: id, name, email and when they signed up.',
        input: none,
        annotations: read,
        run: () => this.players.accounts(),
      }),
    ];
  }

  private playerTools(userId: string): Tool[] {
    return [
      tool({
        name: 'list_upcoming_games',
        description: "Games that haven't started, soonest first, with team fill and myTeamId (your team, or null).",
        input: none,
        annotations: read,
        run: () => this.playerGames.listUpcoming(userId),
      }),
      tool({
        name: 'join_team',
        description:
          'Ask to join a team in an upcoming game. Joins are queued, one per game at a time, so this returns ' +
          '"queued" and a requestId. It fails later if the team is full, the game has started or you are ' +
          'already on a team: check my_games after a few seconds to see whether you got in.',
        input: z.object({ gameId, teamId: z.uuid().describe('A team id from the same game.') }),
        annotations: write,
        run: async ({ gameId, teamId }) => ({ ...(await this.playerGames.requestJoin(userId, gameId, teamId)), gameId, teamId }),
      }),
      tool({
        name: 'leave_team',
        description: "Leave your team in a game. Does nothing if you aren't on one.",
        input: z.object({ gameId }),
        annotations: { ...write, idempotentHint: true },
        run: async ({ gameId }) => {
          await this.playerGames.leave(userId, gameId);
          return { status: 'left', gameId };
        },
      }),
      tool({
        name: 'my_games',
        description: "Upcoming games you're on a team for, soonest first.",
        input: none,
        annotations: read,
        run: async () => {
          const games = await this.playerGames.listUpcoming(userId);
          return games
            .filter((g) => g.myTeamId)
            .map((g) => ({ ...g, myTeam: g.teams.find((t) => t.id === g.myTeamId) }));
        },
      }),
      tool({
        name: 'my_profile',
        description: 'Your Stark profile: id, name, email and when you signed up.',
        input: none,
        annotations: read,
        run: () => this.players.account(userId),
      }),
    ];
  }
}
