import { describe, expect, it } from 'vitest';
import { buildSelectionInput, type SelectionInput, validateSelection, weekFormat } from '../../src/team-of-the-week/selection';
import type { WeekData } from '../../src/team-of-the-week/team-of-the-week.repository';
import { pick } from '../helpers/fake-team-selector';

const appearance = (gameId: string, userId: string, teamId: string, stats: Partial<WeekData['appearances'][number]> = {}) => ({
  gameId,
  userId,
  name: userId.toUpperCase(),
  teamId,
  goals: 0,
  assists: 0,
  cleanSheet: false,
  motm: false,
  ...stats,
});

/** Two 5-a-side games: g1 Reds 3–1 Blues, g2 with no result. Players a–f. */
const week: WeekData = {
  games: [
    { id: 'g1', format: 'five_a_side', scores: [{ teamId: 'reds', goals: 3 }, { teamId: 'blues', goals: 1 }] },
    { id: 'g2', format: 'five_a_side', scores: [] },
  ],
  appearances: [
    appearance('g1', 'a', 'reds', { goals: 2, motm: true }),
    appearance('g1', 'b', 'reds', { assists: 2 }),
    appearance('g1', 'c', 'blues', { goals: 1 }),
    appearance('g1', 'd', 'blues'),
    appearance('g2', 'a', 'x', { goals: 1, cleanSheet: true }),
    appearance('g2', 'e', 'x'),
    appearance('g2', 'f', 'y'),
  ],
};

const ratings = [
  { subjectId: 'c', attributeKey: 'pace.acceleration', average: 5, count: 2 },
  { subjectId: 'c', attributeKey: 'shooting.finishing', average: 4, count: 1 },
  { subjectId: 'a', attributeKey: 'pace.acceleration', average: 3.333333, count: 3 },
  { subjectId: 'b', attributeKey: 'defending.tackling', average: 3.333333, count: 1 },
];

describe('buildSelectionInput', () => {
  const input = buildSelectionInput('2026-12-14', week, ratings);

  it('sizes the team from the format, with that format formations', () => {
    expect(input).toMatchObject({ weekStart: '2026-12-14', format: 'five_a_side', teamSize: 5 });
    expect(input.formations[0]).toBe('1-2-1-1');
  });

  it('includes every player who played, highest rated first, then wins and goals', () => {
    expect(input.candidates.map((c) => c.userId)).toEqual(['c', 'a', 'b', 'd', 'e', 'f']);
  });

  it('sums the week stats across games, with results only from posted games', () => {
    expect(input.candidates.find((c) => c.userId === 'a')).toMatchObject({
      games: 2,
      wins: 1,
      draws: 0,
      losses: 0,
      goals: 3,
      assists: 0,
      cleanSheets: 1,
      motm: 1,
    });
    expect(input.candidates.find((c) => c.userId === 'c')).toMatchObject({ games: 1, wins: 0, losses: 1, goals: 1 });
  });

  it('gives attribute, category and overall averages, rounded, and null when unrated', () => {
    const c = input.candidates.find((x) => x.userId === 'c')!;
    expect(c).toMatchObject({ overall: 4.5, ratingsCount: 3, attributes: { 'pace.acceleration': 5, 'shooting.finishing': 4 } });
    expect(c.categories).toMatchObject({ pace: 5, shooting: 4, passing: null });
    expect(input.candidates.find((x) => x.userId === 'a')!.overall).toBe(3.33);
    expect(input.candidates.find((x) => x.userId === 'd')).toMatchObject({ overall: null, ratingsCount: 0, attributes: {} });
  });
});

describe('weekFormat', () => {
  it('takes the most common format and breaks a tie towards 5-a-side', () => {
    expect(weekFormat(['eleven_a_side', 'eleven_a_side', 'five_a_side'])).toBe('eleven_a_side');
    expect(weekFormat(['eleven_a_side', 'five_a_side'])).toBe('five_a_side');
    expect(weekFormat([])).toBe('five_a_side');
  });
});

describe('validateSelection', () => {
  const input: SelectionInput = buildSelectionInput('2026-12-14', week, ratings);
  const good = pick(input);
  const errorsFor = (output: unknown) => {
    const check = validateSelection(input, output);
    return check.ok ? [] : check.errors;
  };

  it('accepts a full team from the candidates, trimming text', () => {
    const check = validateSelection(input, { ...good, summary: '  Strong week.  ' });
    expect(check).toEqual({ ok: true, selection: { ...good, summary: 'Strong week.' } });
  });

  it('rejects a userId that is not a candidate', () => {
    const players = good.players.map((p, i) => (i === 0 ? { ...p, userId: 'ghost' } : p));
    expect(errorsFor({ ...good, players })).toContain('userId ghost is not in the candidates');
  });

  it('rejects a player picked twice', () => {
    const players = good.players.map((p, i) => (i === 1 ? { ...p, userId: good.players[2].userId } : p));
    expect(errorsFor({ ...good, players })).toContain(`userId ${good.players[2].userId} is picked more than once`);
  });

  it('rejects the wrong number of players', () => {
    expect(errorsFor({ ...good, players: good.players.slice(0, 4) })).toContain('picked 4 players, need exactly 5');
  });

  it("rejects an 11-a-side formation in a 5-a-side week, and positions that don't fill the formation", () => {
    expect(errorsFor({ ...good, formation: '1-4-4-2' })[0]).toMatch(/^formation 1-4-4-2 is not allowed for five_a_side/);
    const players = good.players.map((p) => ({ ...p, position: 'FWD' }));
    expect(errorsFor({ ...good, players })).toContain('1-2-1-1 needs 1 GK, got 0');
  });

  it('rejects output that breaks the schema', () => {
    expect(errorsFor({ formation: '1-2-1-1', players: 'everyone' })).toEqual(
      expect.arrayContaining([expect.stringMatching(/^players:/), expect.stringMatching(/^summary:/)]),
    );
  });
});
