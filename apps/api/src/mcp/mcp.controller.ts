import { All, Controller, Req, Res, UseGuards } from '@nestjs/common';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { McpAuthGuard, type McpRequest } from './mcp-auth.guard';
import { McpTools } from './mcp-tools';
import { principalOf, toAuthInfo } from './principal';

/**
 * The MCP server, over Streamable HTTP. Stateless: every request builds a fresh server holding only
 * the caller's tools, so any API machine can answer any request. See the README for connecting.
 */
@ApiExcludeController()
@UseGuards(McpAuthGuard)
@Controller('mcp')
export class McpController {
  private readonly handle;

  constructor(tools: McpTools) {
    this.handle = toNodeHandler(createMcpHandler(({ authInfo }) => tools.server(principalOf(authInfo))));
  }

  @All()
  async serve(@Req() req: McpRequest, @Res() res: Response) {
    Object.assign(req, { auth: toAuthInfo(req.mcpPrincipal!) });
    await this.handle(req, res, req.body);
  }
}
