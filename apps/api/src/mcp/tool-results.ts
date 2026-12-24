import { HttpException, Logger } from '@nestjs/common';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { MIN_HOURS_BETWEEN_GAMES } from '@stark/shared';

const logger = new Logger('McpTools');

export function toolResult(data: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

type ErrorBody = { message?: string | string[]; conflictingGame?: { name: string; startsAt: Date | string } | null };

/**
 * Turns a service's HttpException into a tool error the model can read and act on. Anything else is
 * logged and reported without internals.
 */
export function toolError(e: unknown): CallToolResult {
  if (!(e instanceof HttpException)) {
    logger.error(e);
    return errorResult(500, 'Something went wrong on the Stark server. Try again.');
  }
  const body = e.getResponse();
  const { message, conflictingGame }: ErrorBody = typeof body === 'object' ? body : { message: body };

  if (conflictingGame !== undefined) {
    const clash = conflictingGame
      ? ` "${conflictingGame.name}" starts at ${new Date(conflictingGame.startsAt).toISOString()}.`
      : '';
    return errorResult(e.getStatus(), `Games must start at least ${MIN_HOURS_BETWEEN_GAMES} hours apart.${clash}`, {
      conflictingGame,
    });
  }
  return errorResult(e.getStatus(), Array.isArray(message) ? message.join('; ') : (message ?? e.message));
}

function errorResult(status: number, message: string, extra: Record<string, unknown> = {}): CallToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
    structuredContent: { error: { status, message, ...extra } },
  };
}
