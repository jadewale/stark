import { ApiProperty } from '@nestjs/swagger';
import {
  DIGEST_RUN_STATUSES,
  DIGEST_TRIGGERS,
  type DigestRequestedResponse,
  type DigestRunResponse,
  type DigestRunStatus,
  type DigestTrigger,
} from '@stark/shared';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class DigestRequestedDto implements DigestRequestedResponse {
  @ApiProperty({ description: 'The Inngest event id. Find the run under this event in the Inngest dashboard.' })
  eventId!: string;
}

export class DigestRunDto implements DigestRunResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: DIGEST_TRIGGERS, enumName: 'DigestTrigger', description: 'The 3-hourly schedule or an admin.' })
  requestedBy!: DigestTrigger;
  @ApiProperty({ enum: DIGEST_RUN_STATUSES, enumName: 'DigestRunStatus', description: 'skipped means there were no new games.' })
  status!: DigestRunStatus;
  @ApiProperty({ format: 'date-time', description: 'The run covers games created after this time.' }) windowStart!: string;
  @ApiProperty({ format: 'date-time', description: 'The run covers games created up to and including this time.' }) windowEnd!: string;
  @ApiProperty({ description: 'Games announced.' }) gamesCount!: number;
  @ApiProperty({ description: 'Users emailed.' }) recipients!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class ListDigestRunsQuery {
  @ApiProperty({ required: false, minimum: 1, maximum: 100, default: 20, description: 'How many runs, newest first (1 to 100).' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
