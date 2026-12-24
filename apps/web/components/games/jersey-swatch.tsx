'use client';

import { JERSEY_COLORS } from '@stark/shared';
import { resolveJerseyColor, type JerseyColorPalette } from '@/lib/contracts';
import { cn } from '@/lib/utils';

export function isWhiteJerseyHex(hex: string): boolean {
  return hex.trim().toUpperCase() === '#FFFFFF';
}

function isBlackJerseyHex(hex: string): boolean {
  return hex.trim().toUpperCase() === '#111111';
}

export interface JerseySwatchProps {
  /** Key in `JERSEY_COLORS` (e.g. `'red'`, `'white'`). */
  jerseyColor: string;
  /** Optional team name used in accessible label and tooltip. */
  teamName?: string;
  /** Optional palette override (e.g. from `useJerseyColors()`). Defaults to `@stark/shared` `JERSEY_COLORS`. */
  palette?: JerseyColorPalette;
  size?: 'sm' | 'md';
  decorative?: boolean;
  className?: string;
}

export function JerseySwatch({
  jerseyColor,
  teamName,
  palette = JERSEY_COLORS,
  size = 'md',
  decorative = false,
  className,
}: JerseySwatchProps) {
  const jersey = resolveJerseyColor(jerseyColor, palette);
  const isWhite = isWhiteJerseyHex(jersey.hex);
  const isBlack = isBlackJerseyHex(jersey.hex);

  const label = teamName ? `${teamName} ${jersey.label} jersey` : `${jersey.label} jersey`;
  const title = teamName ? `${teamName} (${jersey.label} jersey)` : `${jersey.label} jersey`;

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
      title={decorative ? undefined : title}
      data-jersey-color={jerseyColor}
      className={cn(
        'inline-block shrink-0 rounded-sm border shadow-xs',
        size === 'sm' ? 'size-3.5' : 'size-4',
        isWhite
          ? 'border-zinc-400 dark:border-zinc-500'
          : isBlack
            ? 'border-foreground/25 dark:border-white/30'
            : 'border-foreground/20',
        className,
      )}
      style={{ backgroundColor: jersey.hex }}
    />
  );
}
