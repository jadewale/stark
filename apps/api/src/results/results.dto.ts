import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GAME_FORMATS,
  type GameFormat,
  type GameResult,
  JERSEY_COLOR_KEYS,
  JERSEY_COLORS,
  type JerseyColor,
  MAX_GOALS,
  type PlayerMatchStats,
  type TeamOutcome,
  type TeamScore,
} from '@stark/shared';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const trimOrNull = Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value));
/** Forms send booleans as "true" / "false". */
const toBoolean = Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value));

/** The body field for a team's goals, by its jersey colour: redGoals, blueGoals, ... */
export function goalsField(color: JerseyColor) {
  return `${color}Goals` as const;
}

/**
 * Goals are keyed by jersey colour, which is unique within a game, so the same flat shape works as a
 * Swagger form and as JSON. Give a value for every team in the game and none for colours not in it.
 */
export class PostResultDto {
  @ApiPropertyOptional({ example: 'Ada (admin)', maxLength: 60, description: 'Who posted the result. Free text, optional.' })
  @IsOptional()
  @trimOrNull
  @IsString()
  @MaxLength(60)
  postedBy?: string;

  @ApiPropertyOptional({ example: 'Close game, settled by a late header.', maxLength: 1000, description: 'Optional match notes.' })
  @IsOptional()
  @trimOrNull
  @IsString()
  @MaxLength(1000)
  notes?: string;

  redGoals?: number;
  blueGoals?: number;
  greenGoals?: number;
  yellowGoals?: number;
  whiteGoals?: number;
  blackGoals?: number;
}

for (const color of JERSEY_COLOR_KEYS) {
  const field = goalsField(color);
  const decorators = [
    ApiPropertyOptional({
      type: 'integer',
      minimum: 0,
      maximum: MAX_GOALS,
      example: color === 'red' ? 3 : color === 'blue' ? 2 : undefined,
      description: `Goals for the team in ${JERSEY_COLORS[color].label}, 0 to ${MAX_GOALS}. Required if a team in the game wears ${color}; leave blank otherwise.`,
    }),
    IsOptional(),
    // A blank form field means no team in that colour.
    Transform(({ value }) => (value === '' || value == null ? undefined : Number(value))),
    IsInt(),
    Min(0),
    Max(MAX_GOALS),
  ];
  for (const decorate of decorators) decorate(PostResultDto.prototype, field);
}

const count = (label: string) => ({
  type: 'integer' as const,
  minimum: 0,
  maximum: MAX_GOALS,
  default: 0,
  example: 0,
  description: `${label}, 0 to ${MAX_GOALS}. Defaults to 0.`,
});

/** A player's full line for a game. PUT replaces it: anything left out goes back to 0 / false. */
export class PlayerStatsDto {
  @ApiPropertyOptional(count('Goals scored'))
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_GOALS)
  goals: number = 0;

  @ApiPropertyOptional(count('Assists'))
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_GOALS)
  assists: number = 0;

  @ApiPropertyOptional({ type: Boolean, default: false, description: 'Kept a clean sheet. Defaults to false.' })
  @IsOptional()
  @toBoolean
  @IsBoolean()
  cleanSheet: boolean = false;

  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description: 'Man of the match. One per game: setting it takes it from whoever had it. Defaults to false.',
  })
  @IsOptional()
  @toBoolean
  @IsBoolean()
  motm: boolean = false;
}

// ---- Responses ----

export class TeamScoreDto implements TeamScore {
  @ApiProperty({ format: 'uuid' }) teamId!: string;
  @ApiProperty({ example: 'Red Lions' }) name!: string;
  @ApiProperty({ example: 'red', description: 'A JerseyColor key.' }) jerseyColor!: string;
  @ApiProperty({ example: 3 }) goals!: number;
  @ApiProperty({ enum: ['win', 'draw', 'loss'], enumName: 'TeamOutcome' }) outcome!: TeamOutcome;
}

export class PlayerMatchStatsDto implements PlayerMatchStats {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ example: 'Ada Okafor' }) name!: string;
  @ApiProperty({ format: 'uuid' }) teamId!: string;
  @ApiProperty({ example: 2 }) goals!: number;
  @ApiProperty({ example: 1 }) assists!: number;
  @ApiProperty() cleanSheet!: boolean;
  @ApiProperty() motm!: boolean;
}

export class GameResultDto implements GameResult {
  @ApiProperty({ format: 'uuid' }) gameId!: string;
  @ApiProperty({ example: 'Thursday night 5s' }) gameName!: string;
  @ApiProperty({ enum: Object.keys(GAME_FORMATS), enumName: 'GameFormat' }) format!: GameFormat;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty({ type: [TeamScoreDto], description: 'Every team, highest score first.' }) scores!: TeamScoreDto[];
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: String, nullable: true }) postedBy!: string | null;
  @ApiProperty({ format: 'date-time' }) postedAt!: string;
  @ApiProperty({ type: [PlayerMatchStatsDto], description: 'Most goals first.' }) playerStats!: PlayerMatchStatsDto[];
}
