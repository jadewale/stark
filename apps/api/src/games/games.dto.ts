import { ApiProperty } from '@nestjs/swagger';
import { GAME_FORMATS, type GameFormat, type GameView, type JoinRequestAccepted, type TeamView } from '@stark/shared';

export class TeamViewDto implements TeamView {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Reds' }) name!: string;
  @ApiProperty({ example: 'red', description: 'As stored on the team; a JERSEY_COLORS key' }) jerseyColor!: string;
  @ApiProperty({ example: 4 }) memberCount!: number;
}

export class GameViewDto implements GameView {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Thursday night 5s' }) name!: string;
  @ApiProperty({ enum: Object.keys(GAME_FORMATS) }) format!: GameFormat;
  @ApiProperty({ example: 7 }) maxSquadSize!: number;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty({ format: 'date-time' }) endsAt!: string;
  @ApiProperty({ type: [TeamViewDto] }) teams!: TeamViewDto[];
  @ApiProperty({ format: 'uuid', nullable: true, type: String }) myTeamId!: string | null;
}

export class JoinRequestAcceptedDto implements JoinRequestAccepted {
  @ApiProperty({ format: 'uuid' }) requestId!: string;
  @ApiProperty({ enum: ['queued'] }) status!: 'queued';
}
