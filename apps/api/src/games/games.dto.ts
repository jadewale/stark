import { ApiProperty } from '@nestjs/swagger';
import { GAME_FORMATS, type GameFormat, type GameView, type JoinRequestAccepted, type TeamMemberView, type TeamView } from '@stark/shared';

export class TeamMemberViewDto implements TeamMemberView {
  @ApiProperty({ format: 'uuid', description: "The player's user id." }) id!: string;
  @ApiProperty({ example: 'Sam Okafor' }) name!: string;
  @ApiProperty({ type: String, nullable: true, description: 'Avatar URL: uploaded picture, else Google photo, else null.' }) image!: string | null;
}

export class TeamViewDto implements TeamView {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Reds' }) name!: string;
  @ApiProperty({ example: 'red', description: 'As stored on the team; a JERSEY_COLORS key' }) jerseyColor!: string;
  @ApiProperty({ example: 4 }) memberCount!: number;
  @ApiProperty({ type: [TeamMemberViewDto], description: 'In the order they joined.' }) members!: TeamMemberViewDto[];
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
