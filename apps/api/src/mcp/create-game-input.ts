import { ValidationPipe } from '@nestjs/common';
import { GAME_FORMATS, type GameFormat, JERSEY_COLOR_KEYS, MAX_TEAMS_PER_GAME, MIN_HOURS_BETWEEN_GAMES } from '@stark/shared';
import { z } from 'zod';
import { CreateGameDto, MAX_SQUAD_SIZE, MIN_SQUAD_SIZE } from '../admin/games.dto';
import { VALIDATION_OPTIONS } from '../validation';

const FORMATS = Object.keys(GAME_FORMATS) as [GameFormat, ...GameFormat[]];
const formatHelp = FORMATS.map((f) => `${f} (${GAME_FORMATS[f].label})`).join(', ');

/** create_game's input. Shape and enums only: the admin API's rules run after, in toCreateGameDto. */
export const createGameInput = z.object({
  name: z.string().trim().min(1).max(100).describe('Shown to players. Up to 100 characters.'),
  format: z.enum(FORMATS).describe(`Sets players per side: ${formatHelp}.`),
  startsAt: z.iso
    .datetime({ offset: true })
    .describe(`ISO 8601, in the future, e.g. 2027-01-14T19:00:00Z. No other game may start within ${MIN_HOURS_BETWEEN_GAMES} hours.`),
  endsAt: z.iso.datetime({ offset: true }).describe('ISO 8601, after startsAt.'),
  maxSquadSize: z
    .number()
    .int()
    .min(MIN_SQUAD_SIZE)
    .max(MAX_SQUAD_SIZE)
    .describe(`Max players per team, starters plus subs: at least the format's players per side, at most ${MAX_SQUAD_SIZE}.`),
  teams: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60).describe('Unique within the game.'),
        jerseyColor: z.enum(JERSEY_COLOR_KEYS).describe('Unique within the game.'),
      }),
    )
    .min(2)
    .max(MAX_TEAMS_PER_GAME)
    .describe(`2 to ${MAX_TEAMS_PER_GAME} teams, one per jersey colour.`),
});

export type CreateGameInput = z.infer<typeof createGameInput>;

const validation = new ValidationPipe(VALIDATION_OPTIONS);

/**
 * Runs the same validation as POST /api/admin/games (future start, end after start, squad fits the
 * format, unique names and colours). Throws BadRequestException listing what's wrong.
 */
export function toCreateGameDto(input: CreateGameInput): Promise<CreateGameDto> {
  return validation.transform(input, { type: 'body', metatype: CreateGameDto });
}
