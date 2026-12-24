import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreateGameBodyPipe } from '../../src/admin/create-game-body.pipe';

const pipe = new CreateGameBodyPipe();
const game = {
  name: 'Thursday night 5s',
  format: 'five_a_side',
  startsAt: '2200-01-14T19:00:00.000Z',
  endsAt: '2200-01-14T20:00:00.000Z',
};
const form = (fields: Record<string, string>) => ({ ...game, maxSquadSize: '7', ...fields });
const twoTeams = { team1Name: 'Reds', team1JerseyColor: 'red', team2Name: 'Blues', team2JerseyColor: 'blue' };

const message = (e: unknown) => JSON.stringify((e as BadRequestException).getResponse());

describe('CreateGameBodyPipe', () => {
  it('folds form slots into teams and coerces maxSquadSize, ignoring blank slots', async () => {
    const dto = await pipe.transform(form({ ...twoTeams, team3Name: '', team3JerseyColor: '' }));
    expect(dto.maxSquadSize).toBe(7);
    expect(dto.teams).toEqual([
      { name: 'Reds', jerseyColor: 'red' },
      { name: 'Blues', jerseyColor: 'blue' },
    ]);
  });

  it('accepts the JSON shape unchanged', async () => {
    const teams = [
      { name: 'Whites', jerseyColor: 'white' },
      { name: 'Blacks', jerseyColor: 'black' },
    ];
    const dto = await pipe.transform({ ...game, maxSquadSize: 7, teams });
    expect(dto.teams).toEqual(teams);
  });

  it('rejects a slot with a name but no colour', async () => {
    await expect(pipe.transform(form({ ...twoTeams, team3Name: 'Yellows' }))).rejects.toThrow(
      'team3Name and team3JerseyColor must be given together',
    );
  });

  it('rejects a colour outside the palette, in either shape', async () => {
    const fromForm = await pipe.transform(form({ ...twoTeams, team1JerseyColor: 'pink' })).catch((e) => e);
    expect(fromForm).toBeInstanceOf(BadRequestException);
    expect(message(fromForm)).toContain('jerseyColor must be one of the following values');

    const teams = [
      { name: 'A', jerseyColor: '#d32f2f' },
      { name: 'B', jerseyColor: 'blue' },
    ];
    await expect(pipe.transform({ ...game, maxSquadSize: 7, teams })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects one team, a repeated colour, and an unknown field', async () => {
    for (const fields of [
      { team1Name: 'Reds', team1JerseyColor: 'red' },
      { ...twoTeams, team2JerseyColor: 'red' },
      { ...twoTeams, team7Name: 'Extra' },
    ]) {
      await expect(pipe.transform(form(fields))).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
