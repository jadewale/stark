import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GAME_FORMATS, GameFormat } from '@stark/shared';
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

/** One pitch, so more than a few teams per game doesn't make sense (e.g. 4 teams rotating "winner stays on"). */
export const MAX_TEAMS_PER_GAME = 4;
/** Upper bound on a team's squad so a typo can't create a 10,000-player team. */
export const MAX_SQUAD_SIZE = 30;

const FORMATS = Object.keys(GAME_FORMATS) as GameFormat[];
const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class TeamInput {
  @ApiProperty({ example: 'Red Lions', maxLength: 60 })
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @ApiProperty({ example: '#d32f2f', description: 'Any CSS colour, e.g. "#d32f2f" or "red". Unique within the game.', maxLength: 30 })
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  jerseyColor!: string;
}

export class CreateGameDto {
  @ApiProperty({ example: 'Thursday night 5s', maxLength: 100 })
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ enum: FORMATS, example: 'five_a_side', description: 'Sets players per side: 5 or 11.' })
  @IsIn(FORMATS)
  format!: GameFormat;

  @ApiProperty({
    example: '2027-01-14T19:00:00.000Z',
    description: 'ISO 8601, in the future. No other game may start within 2 hours of it.',
  })
  @IsISO8601({ strict: true })
  @IsFutureDate()
  startsAt!: string;

  @ApiProperty({ example: '2027-01-14T20:00:00.000Z', description: 'ISO 8601, after startsAt.' })
  @IsISO8601({ strict: true })
  @IsAfterField('startsAt')
  endsAt!: string;

  @ApiProperty({
    example: 7,
    minimum: 5,
    maximum: MAX_SQUAD_SIZE,
    description: 'Max players per team, starters plus subs. At least the players per side (5 or 11).',
  })
  @IsInt()
  @Max(MAX_SQUAD_SIZE)
  @FitsFormat()
  maxSquadSize!: number;

  @ApiProperty({
    type: [TeamInput],
    minItems: 2,
    maxItems: MAX_TEAMS_PER_GAME,
    description: `2 to ${MAX_TEAMS_PER_GAME} teams. Names and jersey colours must be unique within the game (case-insensitive).`,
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

/** Format and teams are fixed once a game exists. */
export class UpdateGameDto {
  @ApiPropertyOptional({ example: 'Thursday night 5s (moved)', maxLength: 100 })
  @IsOptional()
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ example: '2027-01-14T21:00:00.000Z', description: 'ISO 8601, in the future.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @IsFutureDate()
  startsAt?: string;

  @ApiPropertyOptional({ example: '2027-01-14T22:00:00.000Z', description: 'ISO 8601, after startsAt.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @IsAfterField('startsAt')
  endsAt?: string;

  @ApiPropertyOptional({
    example: 8,
    maximum: MAX_SQUAD_SIZE,
    description: "At least the format's players per side, and no smaller than any team's current member count.",
  })
  @IsOptional()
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
  @ApiProperty({ example: '#d32f2f' }) jerseyColor!: string;
  @ApiProperty({ example: 3, description: 'Players on the squad.' }) memberCount!: number;
  @ApiProperty({ example: 4, description: 'maxSquadSize minus memberCount.' }) spotsLeft!: number;
}

export class TeamDetailDto extends TeamSummaryDto {
  @ApiProperty({ type: [MemberDto] }) members!: MemberDto[];
}

export class GameDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Thursday night 5s' }) name!: string;
  @ApiProperty({ enum: FORMATS }) format!: GameFormat;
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
