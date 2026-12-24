import { EVENTS } from '@stark/shared';
import { NonRetriableError } from 'inngest';
import OpenAI from 'openai';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendEvent } from '../../src/inngest/client';
import { OpenAITeamSelector } from '../../src/team-of-the-week/openai-team-selector';
import { pickTeamOfTheWeek, teamOfTheWeekFunction } from '../../src/team-of-the-week/team-of-the-week.function';
import { TeamOfTheWeekService } from '../../src/team-of-the-week/team-of-the-week.service';
import { FakePlayersRepository } from '../helpers/fake-players-repository';
import { FakeTeamOfTheWeekRepository } from '../helpers/fake-team-of-the-week-repository';
import { FakeTeamSelector, fakeStep, pick } from '../helpers/fake-team-selector';

vi.mock('../../src/inngest/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/inngest/client')>()),
  sendEvent: vi.fn(async () => ({ ids: ['evt'] })),
}));

const WEEK = '2026-12-14';

function weekOf(players: number) {
  return {
    games: [{ id: 'g1', format: 'five_a_side' as const, scores: [{ teamId: 't1', goals: 2 }, { teamId: 't2', goals: 0 }] }],
    appearances: Array.from({ length: players }, (_, i) => ({
      gameId: 'g1',
      userId: `p${i}`,
      name: `Player ${i}`,
      teamId: i % 2 ? 't2' : 't1',
      goals: i === 0 ? 2 : 0,
      assists: 0,
      cleanSheet: false,
      motm: i === 0,
    })),
  };
}

describe('pickTeamOfTheWeek', () => {
  let repo: FakeTeamOfTheWeekRepository;
  let ratings: FakePlayersRepository;
  let selector: FakeTeamSelector;
  let step: ReturnType<typeof fakeStep>;
  const run = () => pickTeamOfTheWeek({ repo, ratings, selector }, WEEK, step);

  beforeEach(() => {
    repo = new FakeTeamOfTheWeekRepository();
    ratings = new FakePlayersRepository();
    selector = new FakeTeamSelector();
    step = fakeStep();
    repo.week = weekOf(8);
  });

  it('loads, selects, validates and stores in separate steps, GK first', async () => {
    await expect(run()).resolves.toEqual({ status: 'picked', weekStart: WEEK, formation: '1-2-1-1', model: 'fake-model' });
    expect(step.ids).toEqual(['load-input', 'select-team', 'validate', 'store']);
    const saved = repo.saved.get(WEEK)!;
    expect(saved).toMatchObject({ format: 'five_a_side', formation: '1-2-1-1', model: 'fake-model' });
    expect(saved.players.map((p) => p.position)).toEqual(['GK', 'DEF', 'DEF', 'MID', 'FWD']);
    expect(saved.players[0]).toMatchObject({ userId: 'p0', games: 1, wins: 1, goals: 2, motm: 1 });
  });

  it('asks the model again once, with the problems, when the first answer is invalid', async () => {
    selector.answers = [{ formation: '1-2-1-1', players: [], summary: 'x' }];
    await expect(run()).resolves.toMatchObject({ status: 'picked' });
    expect(step.ids).toEqual(['load-input', 'select-team', 'validate', 'select-team-retry', 'validate-retry', 'store']);
    expect(selector.calls[1].problems).toContain('picked 0 players, need exactly 5');
  });

  it('fails without retries when the second answer is invalid too, storing nothing', async () => {
    const input = (await import('../../src/team-of-the-week/selection')).buildSelectionInput(WEEK, repo.week, []);
    const ghost = { ...pick(input), players: pick(input).players.map((p, i) => (i ? p : { ...p, userId: 'ghost' })) };
    selector.answers = [ghost, ghost];
    const err = await run().catch((e) => e);
    expect(err).toBeInstanceOf(NonRetriableError);
    expect(err.message).toMatch(/invalid team twice: userId ghost is not in the candidates/);
    expect(selector.calls).toHaveLength(2);
    expect(repo.saved.size).toBe(0);
  });

  it('skips a week that already has a team, without calling the model', async () => {
    await run();
    selector.calls = [];
    await expect(run()).resolves.toEqual({ status: 'already_picked', weekStart: WEEK });
    expect(selector.calls).toHaveLength(0);
  });

  it('skips a week with fewer players than one side', async () => {
    repo.week = weekOf(4);
    await expect(run()).resolves.toEqual({ status: 'not_enough_players', weekStart: WEEK, players: 4, needed: 5 });
    expect(selector.calls).toHaveLength(0);
  });

  it('passes the players ratings to the model', async () => {
    ratings.ratings = [4, 5].map((stars) => ({
      id: `r${stars}`,
      raterId: `rater${stars}`,
      subjectId: 'p7',
      attributeKey: 'pace.acceleration' as const,
      stars: stars as 4 | 5,
      note: null,
      updatedAt: new Date(),
    }));
    await run();
    expect(selector.calls[0].input.candidates[0]).toMatchObject({ userId: 'p7', overall: 4.5, ratingsCount: 2 });
  });
});

describe('team-of-the-week function config', () => {
  it('runs one at a time, on the Monday 09:00 UTC cron and on request', () => {
    const opts = (teamOfTheWeekFunction as unknown as { opts: Record<string, unknown> }).opts;
    expect(opts).toMatchObject({ id: 'team-of-the-week', concurrency: { limit: 1 } });
    expect(opts.triggers).toEqual([{ cron: 'TZ=UTC 0 9 * * 1' }, expect.objectContaining({ event: EVENTS.teamOfWeekRequested })]);
  });
});

describe('TeamOfTheWeekService.request', () => {
  it('only queues the event, with one event id per week, and defaults to the last full week', async () => {
    const service = new TeamOfTheWeekService(new FakeTeamOfTheWeekRepository());
    await expect(service.request(WEEK)).resolves.toEqual({ weekStart: WEEK, eventId: `team-of-week-${WEEK}`, status: 'queued' });
    expect(sendEvent).toHaveBeenLastCalledWith(EVENTS.teamOfWeekRequested, { weekStart: WEEK }, { id: `team-of-week-${WEEK}` });
    const { weekStart } = await service.request();
    expect(new Date(weekStart).getUTCDay()).toBe(1);
    expect(Date.parse(weekStart)).toBeLessThan(Date.now() - 7 * 24 * 3600_000);
  });
});

describe('OpenAITeamSelector', () => {
  it('fails without retries when OPENAI_API_KEY is not set', async () => {
    const err = await new OpenAITeamSelector({ model: 'gpt-test' }).select({ weekStart: WEEK, format: 'five_a_side', teamSize: 5, formations: ['1-2-1-1'], candidates: [] }).catch((e) => e);
    expect(err).toBeInstanceOf(NonRetriableError);
    expect(err.message).toMatch(/OPENAI_API_KEY is not set/);
  });

  const input = { weekStart: WEEK, format: 'five_a_side' as const, teamSize: 5, formations: ['1-2-1-1'], candidates: [] };
  const failingWith = (status: number) =>
    new OpenAITeamSelector(
      { apiKey: 'sk-test', model: 'gpt-test' },
      { responses: { parse: () => Promise.reject(OpenAI.APIError.generate(status, { message: 'nope' }, 'nope', new Headers())) } } as never,
    );

  it('fails without retries when the project has no access to the model', async () => {
    const err = await failingWith(403).select(input).catch((e) => e);
    expect(err).toBeInstanceOf(NonRetriableError);
    expect(err.message).toMatch(/OpenAI rejected the request for gpt-test/);
  });

  it('lets Inngest retry rate limits and server errors', async () => {
    for (const status of [429, 500]) {
      const err = await failingWith(status).select(input).catch((e) => e);
      expect(err).not.toBeInstanceOf(NonRetriableError);
      expect(err).toBeInstanceOf(OpenAI.APIError);
    }
  });

  it('returns the parsed team and the model that answered', async () => {
    const parsed = { formation: '1-2-1-1', players: [], summary: 's' };
    const selector = new OpenAITeamSelector(
      { apiKey: 'sk-test', model: 'gpt-test' },
      { responses: { parse: async () => ({ output_parsed: parsed, model: 'gpt-test-2026', status: 'completed' }) } } as never,
    );
    await expect(selector.select(input)).resolves.toEqual({ output: parsed, model: 'gpt-test-2026' });
  });
});
