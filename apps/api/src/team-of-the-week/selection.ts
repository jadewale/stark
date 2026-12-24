// The Team of the Week's data: what the model is given, what it must return, and the checks on it. Pure.
import {
  ALL_FORMATIONS,
  ATTRIBUTE_CATEGORIES,
  FORMATIONS,
  formationSlots,
  GAME_FORMATS,
  type GameFormat,
  outcomesFor,
  POSITIONS,
  type Position,
} from '@stark/shared';
import { z } from 'zod';
import type { SubjectAttributeAverage as AttributeAverage } from '../players/players.repository';
import type { WeekData } from './team-of-the-week.repository';

/** One player who played that week, as the model sees them. */
export type Candidate = {
  userId: string;
  name: string;
  /** Average of every rated attribute's average stars (1–5), or null if nobody rated them. */
  overall: number | null;
  /** Category averages (pace, shooting, ...), null when unrated. */
  categories: Record<string, number | null>;
  /** Average stars per rated attribute key, e.g. "pace.acceleration". */
  attributes: Record<string, number>;
  ratingsCount: number;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  motm: number;
};

export type SelectionInput = {
  weekStart: string;
  format: GameFormat;
  /** Players to pick: one side of the format. */
  teamSize: number;
  formations: readonly string[];
  /** Highest overall first (unrated last), then wins, goals. */
  candidates: Candidate[];
};

export const TeamSelectionSchema = z.object({
  formation: z.enum(ALL_FORMATIONS),
  players: z.array(
    z.object({
      userId: z.string(),
      position: z.enum(POSITIONS),
      reason: z.string(),
    }),
  ),
  summary: z.string(),
});

export type TeamSelection = z.infer<typeof TeamSelectionSchema>;
export type SelectionCheck = { ok: true; selection: TeamSelection } | { ok: false; errors: string[] };

const round = (n: number) => Math.round(n * 100) / 100;
const mean = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null);

/** The week's most common format by games played. A tie goes to 5-a-side, the club's usual game. */
export function weekFormat(formats: GameFormat[]): GameFormat {
  const elevens = formats.filter((f) => f === 'eleven_a_side').length;
  return elevens > formats.length - elevens ? 'eleven_a_side' : 'five_a_side';
}

/** Turns the week's games, appearances and ratings into the model's input. */
export function buildSelectionInput(weekStart: string, week: WeekData, averages: AttributeAverage[]): SelectionInput {
  const format = weekFormat(week.games.map((g) => g.format));
  const outcomeOf = new Map<string, 'win' | 'draw' | 'loss'>();
  for (const game of week.games) {
    const outcomes = outcomesFor(game.scores.map((s) => s.goals));
    game.scores.forEach((s, i) => outcomeOf.set(`${game.id}:${s.teamId}`, outcomes[i]));
  }

  const byUser = new Map<string, Candidate>();
  for (const a of week.appearances) {
    let c = byUser.get(a.userId);
    if (!c) {
      c = { userId: a.userId, name: a.name, ...ratingsFor(a.userId, averages), games: 0, wins: 0, draws: 0, losses: 0, goals: 0, assists: 0, cleanSheets: 0, motm: 0 };
      byUser.set(a.userId, c);
    }
    c.games++;
    const outcome = outcomeOf.get(`${a.gameId}:${a.teamId}`);
    if (outcome === 'win') c.wins++;
    if (outcome === 'draw') c.draws++;
    if (outcome === 'loss') c.losses++;
    c.goals += a.goals;
    c.assists += a.assists;
    c.cleanSheets += Number(a.cleanSheet);
    c.motm += Number(a.motm);
  }

  const candidates = [...byUser.values()].sort(
    (a, b) => (b.overall ?? -1) - (a.overall ?? -1) || b.wins - a.wins || b.goals - a.goals || a.name.localeCompare(b.name),
  );
  return { weekStart, format, teamSize: GAME_FORMATS[format].playersPerSide, formations: FORMATIONS[format], candidates };
}

function ratingsFor(userId: string, averages: AttributeAverage[]) {
  const mine = averages.filter((a) => a.subjectId === userId);
  const byKey = new Map(mine.map((a) => [a.attributeKey, a.average]));
  const categories = Object.fromEntries(
    ATTRIBUTE_CATEGORIES.map((c) => {
      const avg = mean(c.attributes.map((a) => byKey.get(a.key)).filter((v): v is number => v !== undefined));
      return [c.key, avg === null ? null : round(avg)];
    }),
  );
  const overall = mean(mine.map((a) => a.average));
  return {
    overall: overall === null ? null : round(overall),
    categories,
    attributes: Object.fromEntries(mine.map((a) => [a.attributeKey, round(a.average)])),
    ratingsCount: mine.reduce((n, a) => n + a.count, 0),
  };
}

/**
 * Checks the model's answer against its input: the shape, a formation for this format, exactly
 * teamSize players, only candidates' ids, no one twice, and positions that fill the formation.
 */
export function validateSelection(input: SelectionInput, raw: unknown): SelectionCheck {
  const parsed = TeamSelectionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'output'}: ${i.message}`) };
  const selection: TeamSelection = {
    formation: parsed.data.formation,
    summary: parsed.data.summary.trim(),
    players: parsed.data.players.map((p) => ({ ...p, reason: p.reason.trim() })),
  };

  const errors: string[] = [];
  if (!input.formations.includes(selection.formation)) {
    errors.push(`formation ${selection.formation} is not allowed for ${input.format}; use one of ${input.formations.join(', ')}`);
  }
  if (selection.players.length !== input.teamSize) errors.push(`picked ${selection.players.length} players, need exactly ${input.teamSize}`);

  const known = new Set(input.candidates.map((c) => c.userId));
  const seen = new Set<string>();
  for (const p of selection.players) {
    if (!known.has(p.userId)) errors.push(`userId ${p.userId} is not in the candidates`);
    if (seen.has(p.userId)) errors.push(`userId ${p.userId} is picked more than once`);
    seen.add(p.userId);
    if (!p.reason) errors.push(`userId ${p.userId} has no reason`);
  }

  if (input.formations.includes(selection.formation)) {
    const slots = formationSlots(selection.formation);
    for (const position of POSITIONS) {
      const n = selection.players.filter((p) => p.position === position).length;
      if (n !== slots[position]) errors.push(`${selection.formation} needs ${slots[position]} ${position}, got ${n}`);
    }
  }
  if (!selection.summary) errors.push('summary is empty');

  return errors.length ? { ok: false, errors } : { ok: true, selection };
}

/** Orders a picked team GK, DEF, MID, FWD, keeping the model's order within a position. */
export function byPosition<T extends { position: Position }>(players: T[]): T[] {
  return [...players].sort((a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position));
}
