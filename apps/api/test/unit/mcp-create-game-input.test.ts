import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { createGameInput, toCreateGameDto } from '../../src/mcp/create-game-input';

const valid = {
  name: '  Thursday 5s ',
  format: 'five_a_side',
  startsAt: '2030-01-10T19:00:00Z',
  endsAt: '2030-01-10T20:00:00Z',
  maxSquadSize: 7,
  teams: [
    { name: 'Reds', jerseyColor: 'red' },
    { name: 'Blues', jerseyColor: 'blue' },
  ],
};

describe('create_game input', () => {
  it('maps a valid input to the admin CreateGameDto, trimmed', async () => {
    const dto = await toCreateGameDto(createGameInput.parse(valid));
    expect(dto).toMatchObject({ ...valid, name: 'Thursday 5s' });
    expect(dto.teams).toHaveLength(2);
  });

  it.each([
    ['an unknown format', { format: 'seven_a_side' }],
    ['a jersey colour outside the palette', { teams: [{ name: 'A', jerseyColor: 'pink' }, valid.teams[1]] }],
    ['a date that is not ISO 8601', { startsAt: 'next Thursday' }],
    ['a fractional squad size', { maxSquadSize: 7.5 }],
    ['one team', { teams: [valid.teams[0]] }],
  ])('rejects %s in the schema', (_, change) => {
    expect(createGameInput.safeParse({ ...valid, ...change }).success).toBe(false);
  });

  it.each([
    ['a start in the past', { startsAt: '2001-01-10T19:00:00Z', endsAt: '2001-01-10T20:00:00Z' }, /startsAt/],
    ['an end before the start', { endsAt: '2030-01-10T18:00:00Z' }, /endsAt/],
    ['a squad smaller than 11-a-side needs', { format: 'eleven_a_side', maxSquadSize: 7 }, /maxSquadSize/],
    ['two teams in one colour', { teams: [valid.teams[0], { name: 'Other reds', jerseyColor: 'red' }] }, /jerseyColor/],
  ])('rejects %s with the admin API rules', async (_, change, field) => {
    const e = await toCreateGameDto(createGameInput.parse({ ...valid, ...change })).catch((err: unknown) => err);
    expect(e).toBeInstanceOf(BadRequestException);
    expect(JSON.stringify((e as BadRequestException).getResponse())).toMatch(field);
  });
});
