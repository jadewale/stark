// Game rules shared by the API (validation) and the web app (display).

export const GAME_FORMATS = {
  five_a_side: { label: '5-a-side', playersPerSide: 5 },
  eleven_a_side: { label: '11-a-side', playersPerSide: 11 },
} as const;

export type GameFormat = keyof typeof GAME_FORMATS;

/** Two games' start times must be at least this far apart (one pitch). Enforced by the database. */
export const MIN_HOURS_BETWEEN_GAMES = 2;

/**
 * The fixed jersey palette. Teams store the key (e.g. "red"); clients render label and hex.
 * Colours are unique within a game, so the palette size caps the teams per game.
 */
export const JERSEY_COLORS = {
  red: { label: 'Red', hex: '#C8102E' },
  blue: { label: 'Blue', hex: '#1D428A' },
  green: { label: 'Green', hex: '#00843D' },
  yellow: { label: 'Yellow', hex: '#FFD100' },
  white: { label: 'White', hex: '#FFFFFF' },
  black: { label: 'Black', hex: '#111111' },
} as const;

export type JerseyColor = keyof typeof JERSEY_COLORS;

export const JERSEY_COLOR_KEYS = Object.keys(JERSEY_COLORS) as JerseyColor[];

/** One item returned by `GET /api/meta/jersey-colors`. */
export type JerseyColorOption = {
  key: JerseyColor;
  label: string;
  hex: string;
};

/** One team per colour. */
export const MAX_TEAMS_PER_GAME = JERSEY_COLOR_KEYS.length;

export function isJerseyColor(value: string): value is JerseyColor {
  return value in JERSEY_COLORS;
}
