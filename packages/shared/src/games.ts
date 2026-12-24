// Game rules shared by the API (validation) and the web app (display).

export const GAME_FORMATS = {
  five_a_side: { label: '5-a-side', playersPerSide: 5 },
  eleven_a_side: { label: '11-a-side', playersPerSide: 11 },
} as const;

export type GameFormat = keyof typeof GAME_FORMATS;

/** Two games' start times must be at least this far apart (one pitch). Enforced by the database. */
export const MIN_HOURS_BETWEEN_GAMES = 2;
