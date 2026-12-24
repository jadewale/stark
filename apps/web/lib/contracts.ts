import {
  GAME_FORMATS,
  JERSEY_COLOR_KEYS,
  JERSEY_COLORS,
  SOCKET_EVENTS,
  type GameFormat,
  type GameView,
  type JerseyColor,
  type JerseyColorOption,
  type JoinFailureReason,
  type JoinRequestAccepted,
  type RealtimeTokenResponse,
  type SocketPayloads,
  type TeamView,
} from '@stark/shared';

export {
  GAME_FORMATS,
  JERSEY_COLOR_KEYS,
  JERSEY_COLORS,
  SOCKET_EVENTS,
  type GameFormat,
  type GameView,
  type JerseyColor,
  type JerseyColorOption,
  type JoinFailureReason,
  type JoinRequestAccepted,
  type RealtimeTokenResponse,
  type SocketPayloads,
  type TeamView,
};

export interface JerseyColorSpec {
  label: string;
  hex: string;
}

export type JerseyColorPalette = Readonly<Record<string, JerseyColorSpec>>;

export const UNKNOWN_JERSEY_COLOR: JerseyColorSpec = { label: 'Neutral', hex: '#94a3b8' };

export const DEFAULT_JERSEY_COLOR_OPTIONS: readonly JerseyColorOption[] = JERSEY_COLOR_KEYS.map((key) => ({
  key,
  ...JERSEY_COLORS[key],
}));

/** Builds a key-indexed lookup map from `GET /api/meta/jersey-colors` items. */
export function toJerseyColorPalette(options: readonly JerseyColorOption[]): JerseyColorPalette {
  const palette: Record<string, JerseyColorSpec> = {};
  for (const { key, label, hex } of options) {
    palette[key] = { label, hex };
  }
  return palette;
}

/** Resolves a `jerseyColor` palette key to `{ label, hex }`, falling back to neutral grey. */
export function resolveJerseyColor(
  key: string,
  palette: JerseyColorPalette = JERSEY_COLORS,
): JerseyColorSpec {
  if (Object.prototype.hasOwnProperty.call(palette, key)) {
    return palette[key];
  }
  if (palette !== JERSEY_COLORS && Object.prototype.hasOwnProperty.call(JERSEY_COLORS, key)) {
    return JERSEY_COLORS[key as JerseyColor];
  }
  return UNKNOWN_JERSEY_COLOR;
}
