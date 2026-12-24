import { describe, expect, it } from 'vitest';
import { GAME_FORMATS, JERSEY_COLOR_KEYS, JERSEY_COLORS, MAX_TEAMS_PER_GAME, MIN_HOURS_BETWEEN_GAMES } from '../src';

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

describe('JERSEY_COLORS', () => {
  it('is the fixed six-colour palette, each with a label and a hex value', () => {
    expect(JERSEY_COLOR_KEYS).toEqual(['red', 'blue', 'green', 'yellow', 'white', 'black']);
    for (const key of JERSEY_COLOR_KEYS) {
      expect(JERSEY_COLORS[key]).toEqual({ label: expect.any(String), hex: expect.stringMatching(/^#[0-9A-F]{6}$/) });
    }
  });

  it('caps teams per game at one per colour, since colours are unique within a game', () => {
    expect(MAX_TEAMS_PER_GAME).toBe(JERSEY_COLOR_KEYS.length);
  });
});
