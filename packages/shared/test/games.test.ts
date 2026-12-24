import { describe, expect, it } from 'vitest';
import { GAME_FORMATS, MIN_HOURS_BETWEEN_GAMES } from '../src';

describe('GAME_FORMATS', () => {
  it('has exactly the formats the database enum allows, with players per side', () => {
    expect(GAME_FORMATS).toEqual({
      five_a_side: { label: '5-a-side', playersPerSide: 5 },
      eleven_a_side: { label: '11-a-side', playersPerSide: 11 },
    });
  });

  it('keeps games 2 hours apart, matching games_two_hours_apart', () => {
    expect(MIN_HOURS_BETWEEN_GAMES).toBe(2);
  });
});
