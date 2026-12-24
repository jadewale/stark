import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import {
  GAME_FORMATS,
  GameFormat,
  JERSEY_COLOR_KEYS,
  JERSEY_COLORS,
  JerseyColor,
  MAX_TEAMS_PER_GAME,
  MIN_HOURS_BETWEEN_GAMES,
} from '@stark/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { FitsFormat, IsAfterField, IsFutureDate, UniqueBy } from './validators';

/** Upper bound on a team's squad so a typo can't create a 10,000-player team. */
export const MAX_SQUAD_SIZE = 30;

const FORMATS = Object.keys(GAME_FORMATS) as GameFormat[];
const FORMAT_HELP = FORMATS.map((f) => `${f} (${GAME_FORMATS[f].label})`).join(', ');
const COLOR_HELP = JERSEY_COLOR_KEYS.map((k) => `${k} (${JERSEY_COLORS[k].label}, ${JERSEY_COLORS[k].hex})`).join(', ');
export const MIN_SQUAD_SIZE = Math.min(...FORMATS.map((f) => GAME_FORMATS[f].playersPerSide));
const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

const formatProperty = { enum: FORMATS, enumName: 'GameFormat', example: 'five_a_side', description: `Sets players per side: ${FORMAT_HELP}.` };
const colorProperty = { enum: JERSEY_COLOR_KEYS, enumName: 'JerseyColor', description: `Unique within the game. One of ${COLOR_HELP}.` };
const dateTime = (example: string, description: string) => ({ type: String, format: 'date-time', example, description });

export class TeamInput {
  @ApiProperty({ example: 'Red Lions', maxLength: 60, description: 'Unique within the game.' })
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @ApiProperty({ ...colorProperty, example: 'red' })
  @IsIn(JERSEY_COLOR_KEYS)
  jerseyColor!: JerseyColor;
}

export class CreateGameDto {
  @ApiProperty({ example: 'Thursday night 5s', maxLength: 100, description: 'Shown to players.' })
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty(formatProperty)
  @IsIn(FORMATS)
  format!: GameFormat;

  @ApiProperty(
    dateTime('2027-01-14T19:00:00.000Z', `In the future. No other game may start within ${MIN_HOURS_BETWEEN_GAMES} hours of it.`),
  )
  @IsISO8601({ strict: true })
  @IsFutureDate()
  startsAt!: string;

  @ApiProperty(dateTime('2027-01-14T20:00:00.000Z', 'After startsAt.'))
  @IsISO8601({ strict: true })
  @IsAfterField('startsAt')
  endsAt!: string;

  @ApiProperty({
    type: 'integer',
    example: 7,
    minimum: MIN_SQUAD_SIZE,
    maximum: MAX_SQUAD_SIZE,
    description: `Max players per team, starters plus subs. ${MIN_SQUAD_SIZE} to ${MAX_SQUAD_SIZE}, and at least the players per side (5 or 11).`,
  })
  @Type(() => Number)
  @IsInt()
  @Max(MAX_SQUAD_SIZE)
  @FitsFormat()
  maxSquadSize!: number;

  @ApiProperty({
    type: [TeamInput],
    minItems: 2,
    maxItems: MAX_TEAMS_PER_GAME,
    description: `2 to ${MAX_TEAMS_PER_GAME} teams, one per jersey colour. Names and colours are unique within the game.`,
  })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(MAX_TEAMS_PER_GAME)
  @UniqueBy('name')
  @UniqueBy('jerseyColor')
  @ValidateNested({ each: true })
  @Type(() => TeamInput)
  teams!: TeamInput[];
}

/**
 * The form shape of CreateGameDto, for Swagger only. A form can't carry a list of objects, and Swagger
 * renders an enum array as one multi-select (which loses pairing), so teams are numbered slots:
 * team1Name + team1JerseyColor, and so on. CreateGameBodyPipe folds them back into `teams`.
 */
export class CreateGameForm extends OmitType(CreateGameDto, ['teams']) {}

const EXAMPLE_TEAMS = [
  { name: 'Red Lions', jerseyColor: 'red' },
  { name: 'Blue Sharks', jerseyColor: 'blue' },
];
for (let n = 1; n <= MAX_TEAMS_PER_GAME; n++) {
  const required = n <= 2;
  const optional = required ? '' : ' Optional: leave blank for no team.';
  ApiProperty({
    type: String,
    required,
    maxLength: 60,
    example: EXAMPLE_TEAMS[n - 1]?.name ?? '', // blank so Swagger doesn't prefill unused slots
    description: `Team ${n} name, unique within the game.${optional}`,
  })(CreateGameForm.prototype, teamNameField(n));
  ApiProperty({
    ...colorProperty,
    required,
    example: EXAMPLE_TEAMS[n - 1]?.jerseyColor ?? '',
    description: `Team ${n} jersey colour.${optional} ${colorProperty.description}`,
  })(CreateGameForm.prototype, teamColorField(n));
}

export function teamNameField(n: number) {
  return `team${n}Name`;
}
export function teamColorField(n: number) {
  return `team${n}JerseyColor`;
}

/** Format and teams are fixed once a game exists. */
export class UpdateGameDto {
  @ApiPropertyOptional({ example: 'Thursday night 5s (moved)', maxLength: 100, description: 'Shown to players.' })
  @IsOptional()
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional(dateTime('2027-01-14T21:00:00.000Z', 'In the future.'))
  @IsOptional()
  @IsISO8601({ strict: true })
  @IsFutureDate()
  startsAt?: string;

  @ApiPropertyOptional(dateTime('2027-01-14T22:00:00.000Z', 'After startsAt.'))
  @IsOptional()
  @IsISO8601({ strict: true })
  @IsAfterField('startsAt')
  endsAt?: string;

  @ApiPropertyOptional({
    type: 'integer',
    example: 8,
    minimum: MIN_SQUAD_SIZE,
    maximum: MAX_SQUAD_SIZE,
    description: `${MIN_SQUAD_SIZE} to ${MAX_SQUAD_SIZE}, at least the format's players per side, and no smaller than any team's current member count.`,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Max(MAX_SQUAD_SIZE)
  maxSquadSize?: number;
}

// ---- Responses ----

export class MemberDto {
  @ApiProperty({ format: 'uuid', description: 'The membership id.' }) id!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ example: 'Ada Okafor' }) name!: string;
  @ApiProperty({ description: 'When they joined the team.' }) joinedAt!: Date;
}

export class TeamSummaryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Red Lions' }) name!: string;
  @ApiProperty({ example: 'red', description: 'A JerseyColor key; GET /api/meta/jersey-colors has label and hex.' })
  jerseyColor!: string;
  @ApiProperty({ example: 3, description: 'Players on the squad.' }) memberCount!: number;
  @ApiProperty({ example: 4, description: 'maxSquadSize minus memberCount.' }) spotsLeft!: number;
}

export class TeamDetailDto extends TeamSummaryDto {
  @ApiProperty({ type: [MemberDto] }) members!: MemberDto[];
}

export class GameDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Thursday night 5s' }) name!: string;
  @ApiProperty({ enum: FORMATS, enumName: 'GameFormat' }) format!: GameFormat;
  @ApiProperty({ example: 5 }) playersPerSide!: number;
  @ApiProperty({ example: 7 }) maxSquadSize!: number;
  @ApiProperty() startsAt!: Date;
  @ApiProperty() endsAt!: Date;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

export class GameSummaryDto extends GameDto {
  @ApiProperty({ type: [TeamSummaryDto] }) teams!: TeamSummaryDto[];
}

export class GameDetailDto extends GameDto {
  @ApiProperty({ type: [TeamDetailDto] }) teams!: TeamDetailDto[];
}
