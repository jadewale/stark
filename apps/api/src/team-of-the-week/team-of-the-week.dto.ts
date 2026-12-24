import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ALL_FORMATIONS,
  type Formation,
  GAME_FORMATS,
  type GameFormat,
  isWeekStart,
  POSITIONS,
  type Position,
  type TeamOfTheWeek,
  type TeamOfTheWeekPlayer,
  type TeamOfTheWeekRequested,
} from '@stark/shared';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, ValidateBy } from 'class-validator';

/** A Monday as YYYY-MM-DD. */
function IsWeekStart() {
  return ValidateBy({
    name: 'isWeekStart',
    validator: {
      validate: (value: unknown) => typeof value === 'string' && isWeekStart(value),
      defaultMessage: (args) => `${args?.property} must be a Monday as YYYY-MM-DD`,
    },
  });
}

const weekStartProperty = {
  type: String,
  format: 'date',
  example: '2026-12-14',
  description: 'The Monday (UTC) the week starts, YYYY-MM-DD. Weeks run Monday 00:00 to the next Monday 00:00 UTC.',
};

export class RequestTeamOfTheWeekDto {
  @ApiPropertyOptional({
    ...weekStartProperty,
    description: `${weekStartProperty.description} Leave blank for the last full week. Only games that have ended count.`,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  @IsWeekStart()
  weekStart?: string;
}

export class WeekQueryDto {
  @ApiProperty({ ...weekStartProperty, required: true })
  @IsWeekStart()
  week!: string;
}

export class TeamOfTheWeekRequestedDto implements TeamOfTheWeekRequested {
  @ApiProperty({ example: '2026-12-14' }) weekStart!: string;
  @ApiProperty({ description: 'The Inngest event id. A second request for the same week reuses it and is ignored.' }) eventId!: string;
  @ApiProperty({ enum: ['queued'] }) status!: 'queued';
}

export class TeamOfTheWeekPlayerDto implements TeamOfTheWeekPlayer {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ example: 'Ada Okafor' }) name!: string;
  @ApiProperty({ type: String, nullable: true }) image!: string | null;
  @ApiProperty({ enum: POSITIONS, enumName: 'Position' }) position!: Position;
  @ApiProperty({ example: 'Top-rated defender (4.6) and a clean sheet in both games.' }) reason!: string;
  @ApiProperty({ type: Number, nullable: true, example: 4.6, description: 'Overall stars when picked.' }) overall!: number | null;
  @ApiProperty({ example: 2 }) games!: number;
  @ApiProperty({ example: 1 }) wins!: number;
  @ApiProperty({ example: 0 }) goals!: number;
  @ApiProperty({ example: 1 }) assists!: number;
  @ApiProperty({ example: 2 }) cleanSheets!: number;
  @ApiProperty({ example: 0 }) motm!: number;
}

export class TeamOfTheWeekDto implements TeamOfTheWeek {
  @ApiProperty({ example: '2026-12-14' }) weekStart!: string;
  @ApiProperty({ enum: Object.keys(GAME_FORMATS), enumName: 'GameFormat' }) format!: GameFormat;
  @ApiProperty({ enum: ALL_FORMATIONS, enumName: 'Formation', description: 'GK-DEF-MID-FWD.' }) formation!: Formation;
  @ApiProperty() summary!: string;
  @ApiProperty({ example: 'gpt-6.3-astra' }) model!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: [TeamOfTheWeekPlayerDto], description: 'GK first, then DEF, MID, FWD.' }) players!: TeamOfTheWeekPlayerDto[];
}
