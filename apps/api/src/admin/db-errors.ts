import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';

type PgError = { code: string; constraint?: string };

/** The Postgres error behind a failed query. Drizzle wraps it in DrizzleQueryError.cause. */
export function pgError(e: unknown): PgError | undefined {
  for (let err = e; err && typeof err === 'object'; err = (err as { cause?: unknown }).cause) {
    if (typeof (err as PgError).code === 'string') return err as PgError;
  }
  return undefined;
}

export const TWO_HOURS_APART = 'games_two_hours_apart';

const messages: Record<string, string> = {
  [TWO_HOURS_APART]: 'Another game starts within 2 hours of this slot',
  teams_game_name: 'Team names must be unique within a game',
  teams_game_jersey: 'Jersey colours must be unique within a game',
  games_slot_order: 'endsAt must be after startsAt',
  games_squad_fits_format: "maxSquadSize must be at least the format's players per side",
};

/** Maps constraint violations to 409/400. Returns undefined for anything else, which the caller rethrows. */
export function toHttpError(e: unknown): HttpException | undefined {
  const err = pgError(e);
  if (!err) return undefined;
  const message = (err.constraint && messages[err.constraint]) || undefined;
  switch (err.code) {
    case '23P01': // exclusion_violation
    case '23505': // unique_violation
      return new ConflictException(message ?? 'Conflicts with an existing record');
    case '23514': // check_violation
      return new BadRequestException(message ?? 'Value breaks a database rule');
    default:
      return undefined;
  }
}
