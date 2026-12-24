import { ValidateBy, ValidationOptions } from 'class-validator';
import { GAME_FORMATS, GameFormat } from '@stark/shared';

/** The ISO date is later than now. */
export function IsFutureDate(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isFutureDate',
      validator: {
        validate: (value: unknown) => typeof value === 'string' && Date.parse(value) > Date.now(),
        defaultMessage: (args) => `${args?.property} must be in the future`,
      },
    },
    options,
  );
}

/** The ISO date is later than the sibling ISO date `field`. Skipped when `field` is absent (PATCH). */
export function IsAfterField(field: string, options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isAfterField',
      constraints: [field],
      validator: {
        validate: (value: unknown, args) => {
          const other = (args?.object as Record<string, unknown>)[field];
          if (typeof other !== 'string') return true;
          return typeof value === 'string' && Date.parse(value) > Date.parse(other);
        },
        defaultMessage: (args) => `${args?.property} must be after ${field}`,
      },
    },
    options,
  );
}

/** maxSquadSize is at least the players per side of the sibling `format`. */
export function FitsFormat(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'fitsFormat',
      validator: {
        validate: (value: unknown, args) => {
          const format = (args?.object as { format?: string }).format;
          if (!format || !(format in GAME_FORMATS)) return true; // the format's own validator reports it
          return typeof value === 'number' && value >= GAME_FORMATS[format as GameFormat].playersPerSide;
        },
        defaultMessage: (args) => {
          const format = (args?.object as { format?: GameFormat }).format!;
          return `${args?.property} must be at least ${GAME_FORMATS[format].playersPerSide} for ${GAME_FORMATS[format].label}`;
        },
      },
    },
    options,
  );
}

/** No two array items share `key`, compared trimmed and case-insensitively. */
export function UniqueBy(key: string, options?: ValidationOptions) {
  return ValidateBy(
    {
      name: `uniqueBy_${key}`,
      validator: {
        validate: (value: unknown) => {
          if (!Array.isArray(value)) return true;
          const seen = value.map((item) => String(item?.[key] ?? '').trim().toLowerCase());
          return new Set(seen).size === seen.length;
        },
        defaultMessage: (args) => `each item in ${args?.property} must have a unique ${key}`,
      },
    },
    options,
  );
}
