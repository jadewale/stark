'use client';

import { STAR_MAX, STAR_MIN } from '@stark/shared';
import { StarIcon } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

export type StarRatingSize = 'sm' | 'md' | 'lg';

const ICON_SIZES: Record<StarRatingSize, string> = {
  sm: 'size-3.5',
  md: 'size-4',
  lg: 'size-5',
};

const BUTTON_PADDING: Record<StarRatingSize, string> = {
  sm: 'p-0.5',
  md: 'p-0.5',
  lg: 'p-1',
};

export interface StarRatingProps {
  /** Rating value (supports decimals in display mode; integers in input mode). `null` or `0` means unrated. */
  value: number | null;
  /** When provided and `readOnly` is false, renders an interactive keyboard-accessible radiogroup. */
  onChange?: (stars: number) => void;
  /** Minimum selectable star value (defaults to 1). */
  min?: number;
  /** Maximum star value (defaults to 5). */
  max?: number;
  /** Force display-only mode even if `onChange` is passed. */
  readOnly?: boolean;
  /** Disables interaction in input mode. */
  disabled?: boolean;
  /** Icon size. */
  size?: StarRatingSize;
  /** Accessible label for screen readers. */
  ariaLabel?: string;
  /** Optional id for linking with a `<label htmlFor>` or `<FormControl>`. */
  id?: string;
  /** Optional aria-describedby forwarded from `<FormControl>`. */
  'aria-describedby'?: string;
  /** Optional aria-invalid forwarded from `<FormControl>`. */
  'aria-invalid'?: boolean | 'true' | 'false';
  className?: string;
}

type StarFill = 'full' | 'half' | 'empty';

/**
 * Rounds an average to the nearest half-star and classifies each star slot.
 * For example, 3.74 -> 3.5 (3 full, 1 half, 1 empty); 3.75 -> 4.0 (4 full, 1 empty).
 */
export function getStarFillState(value: number | null, starIndex: number): StarFill {
  if (value === null || !Number.isFinite(value) || value <= 0) return 'empty';
  const rounded = Math.round(value * 2) / 2;
  if (rounded >= starIndex) return 'full';
  if (rounded >= starIndex - 0.5) return 'half';
  return 'empty';
}

function StarGlyph({ fill, size }: { fill: StarFill; size: StarRatingSize }) {
  const sizeClass = ICON_SIZES[size];

  if (fill === 'full') {
    return (
      <StarIcon
        aria-hidden
        data-star-fill="full"
        className={cn(
          sizeClass,
          'fill-amber-400 text-amber-400 dark:fill-amber-400 dark:text-amber-400',
        )}
      />
    );
  }

  if (fill === 'half') {
    return (
      <span
        aria-hidden
        data-star-fill="half"
        className={cn('relative inline-flex shrink-0', sizeClass)}
      >
        <StarIcon className={cn(sizeClass, 'text-muted-foreground/45')} />
        <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
          <StarIcon
            className={cn(
              sizeClass,
              'fill-amber-400 text-amber-400 dark:fill-amber-400 dark:text-amber-400',
            )}
          />
        </span>
      </span>
    );
  }

  return (
    <StarIcon
      aria-hidden
      data-star-fill="empty"
      className={cn(sizeClass, 'text-muted-foreground/45')}
    />
  );
}

export function StarRating({
  value,
  onChange,
  min = STAR_MIN,
  max = STAR_MAX,
  readOnly = false,
  disabled = false,
  size = 'md',
  ariaLabel,
  id,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  className,
}: StarRatingProps) {
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const stars = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const isInteractive = Boolean(onChange) && !readOnly;

  if (!isInteractive) {
    const numeric = value !== null && Number.isFinite(value) && value > 0 ? value : null;
    const formatted = numeric !== null ? Number(numeric.toFixed(1)).toString() : null;
    const label =
      ariaLabel ??
      (formatted !== null ? `${formatted} out of ${max} stars` : 'Not rated yet');

    return (
      <span
        id={id}
        role="img"
        aria-label={label}
        aria-describedby={ariaDescribedBy}
        className={cn('inline-flex items-center gap-0.5 align-middle', className)}
      >
        {stars.map((star) => (
          <StarGlyph key={star} fill={getStarFillState(numeric, star)} size={size} />
        ))}
      </span>
    );
  }

  const currentValue = value !== null && value >= min && value <= max ? Math.round(value) : null;
  const visualValue = hoveredStar ?? currentValue ?? 0;

  function focusStar(star: number) {
    const idx = star - min;
    buttonRefs.current[idx]?.focus();
  }

  function selectStar(star: number) {
    if (disabled || !onChange) return;
    onChange(star);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, star: number) {
    if (disabled) return;
    let nextStar: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      nextStar = currentValue === null ? min : Math.min(max, star + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      nextStar = currentValue === null ? min : Math.max(min, star - 1);
    } else if (event.key === 'Home') {
      nextStar = min;
    } else if (event.key === 'End') {
      nextStar = max;
    }

    if (nextStar !== null) {
      event.preventDefault();
      selectStar(nextStar);
      focusStar(nextStar);
    }
  }

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={ariaLabel ?? 'Star rating'}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      aria-disabled={disabled || undefined}
      onMouseLeave={() => setHoveredStar(null)}
      className={cn('inline-flex items-center gap-0.5', className)}
    >
      {stars.map((star, idx) => {
        const checked = currentValue === star;
        const isTabStop = currentValue !== null ? checked : star === min;
        const filled = visualValue >= star;

        return (
          <button
            key={star}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
            tabIndex={disabled ? -1 : isTabStop ? 0 : -1}
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              selectStar(star);
            }}
            onMouseEnter={() => {
              if (!disabled) setHoveredStar(star);
            }}
            onFocus={() => setHoveredStar(null)}
            onKeyDown={(e) => handleKeyDown(e, star)}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center rounded-sm transition-transform outline-none',
              'hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
              'disabled:pointer-events-none disabled:opacity-50',
              BUTTON_PADDING[size],
            )}
          >
            <StarGlyph fill={filled ? 'full' : 'empty'} size={size} />
          </button>
        );
      })}
    </div>
  );
}
