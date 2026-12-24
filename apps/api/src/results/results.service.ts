import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EVENTS, type GameResult, isJerseyColor, outcomesFor, type PlayerMatchStats } from '@stark/shared';
import { pgError } from '../admin/db-errors';
import { sendEvent } from '../inngest/client';
import { goalsField, PlayerStatsDto, PostResultDto } from './results.dto';
import { type GameForResult, RESULTS_REPOSITORY, type ResultsRepository } from './results.repository';

const ONE_MOTM = 'player_match_stats_one_motm';

@Injectable()
export class ResultsService {
  constructor(@Inject(RESULTS_REPOSITORY) private readonly repo: ResultsRepository) {}

  /** Creates or replaces the result. Only after the game's endsAt, with goals for exactly its teams. */
  async postResult(gameId: string, dto: PostResultDto): Promise<GameResult> {
    const game = await this.endedGame(gameId);
    await this.repo.saveResult(gameId, { postedBy: dto.postedBy ?? null, notes: dto.notes ?? null, scores: scoresFor(game, dto) });
    const result = await this.getResult(gameId);
    // The result is saved either way; a lost event must not turn the admin's PUT into an error.
    await sendEvent(EVENTS.gameResultPosted, { gameId, postedAt: result.postedAt }, { id: `game-result-posted-${gameId}-${result.postedAt}` }).catch(
      (err) => console.error(`game/result-posted not sent for ${gameId}:`, err),
    );
    return result;
  }

  /** Replaces one player's stats for the game. Only after endsAt, and only for a member of the game. */
  async saveStats(gameId: string, userId: string, dto: PlayerStatsDto): Promise<PlayerMatchStats> {
    await this.endedGame(gameId);
    try {
      const outcome = await this.repo.saveStats(gameId, userId, dto);
      if (outcome === 'not_member') throw new NotFoundException("That player isn't on a team in this game");
    } catch (e) {
      if (pgError(e)?.constraint === ONE_MOTM) throw new ConflictException('Another player was made man of the match at the same time');
      throw e;
    }
    return (await this.repo.listStats(gameId)).find((s) => s.userId === userId)!;
  }

  async getResult(gameId: string): Promise<GameResult> {
    const game = await this.repo.findGame(gameId);
    if (!game) throw new NotFoundException('Game not found');
    const [result, playerStats] = await Promise.all([this.repo.getResult(gameId), this.repo.listStats(gameId)]);
    if (!result) throw new NotFoundException('No result has been posted for this game');

    const outcomes = outcomesFor(result.scores.map((s) => s.goals));
    const scores = result.scores.map((s, i) => ({ ...s, outcome: outcomes[i] })).sort((a, b) => b.goals - a.goals);
    return {
      gameId,
      gameName: game.name,
      format: game.format,
      startsAt: game.startsAt.toISOString(),
      scores,
      notes: result.notes,
      postedBy: result.postedBy,
      postedAt: result.postedAt.toISOString(),
      playerStats,
    };
  }

  private async endedGame(gameId: string): Promise<GameForResult> {
    const game = await this.repo.findGame(gameId);
    if (!game) throw new NotFoundException('Game not found');
    if (game.endsAt > new Date()) throw new ConflictException("Game hasn't ended");
    return game;
  }
}

/** Matches each goals field to the game's team in that colour. Every team needs a score; no other colour may have one. */
function scoresFor(game: GameForResult, dto: PostResultDto) {
  const teamColors = new Set(game.teams.map((t) => t.jerseyColor));
  const stray = Object.keys(dto).filter((key) => key.endsWith('Goals') && dto[key as keyof PostResultDto] !== undefined)
    .map((key) => key.slice(0, -'Goals'.length))
    .filter((color) => !teamColors.has(color));
  if (stray.length) throw new BadRequestException(`No team in this game wears ${stray.join(', ')}`);

  return game.teams.map((team) => {
    const field = isJerseyColor(team.jerseyColor) ? goalsField(team.jerseyColor) : undefined;
    const goals = field ? dto[field] : undefined;
    if (goals === undefined) throw new BadRequestException(`Give goals for ${team.name}${field ? ` (${field})` : ''}`);
    return { teamId: team.id, goals };
  });
}
