import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { toolError, toolResult } from '../../src/mcp/tool-results';

const text = (r: ReturnType<typeof toolError>) => (r.content[0] as { text: string }).text;

describe('tool results', () => {
  it('returns data as JSON text', () => {
    expect(JSON.parse(text(toolResult({ a: 1 })))).toEqual({ a: 1 });
  });

  it('turns a slot clash into "games must start 2 hours apart", naming the other game', () => {
    const clash = new ConflictException({
      statusCode: 409,
      message: 'Another game starts within 2 hours of this slot',
      conflictingGame: { id: 'g1', name: 'Thursday 5s', startsAt: new Date('2030-01-10T19:00:00Z') },
    });
    const result = toolError(clash);
    expect(result.isError).toBe(true);
    expect(text(result)).toBe('Games must start at least 2 hours apart. "Thursday 5s" starts at 2030-01-10T19:00:00.000Z.');
    expect(result.structuredContent).toMatchObject({ error: { status: 409, conflictingGame: { id: 'g1' } } });
  });

  it('joins validation messages', () => {
    const result = toolError(new BadRequestException(['startsAt must be in the future', 'endsAt must be after startsAt']));
    expect(text(result)).toBe('startsAt must be in the future; endsAt must be after startsAt');
    expect(result.structuredContent).toMatchObject({ error: { status: 400 } });
  });

  it('keeps plain HTTP errors', () => {
    expect(text(toolError(new NotFoundException('Game not found')))).toBe('Game not found');
    expect(text(toolError(new ConflictException('Team is full')))).toBe('Team is full');
  });

  it('hides unexpected errors', () => {
    const result = toolError(new Error('connection to 10.0.0.3 refused'));
    expect(text(result)).not.toMatch(/10\.0\.0\.3/);
    expect(result.structuredContent).toMatchObject({ error: { status: 500 } });
  });
});
