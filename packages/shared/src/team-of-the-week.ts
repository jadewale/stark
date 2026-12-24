// AI Team of the Week: picked by an Inngest job each Monday from the previous Mon–Sun (UTC).
import type { GameFormat } from './games';

export const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const;
export type Position = (typeof POSITIONS)[number];

/**
 * Formations the model may choose, written GK-DEF-MID-FWD, per format. The team uses the week's most
 * common format (by games played); a tie goes to 5-a-side. The first formation is the suggested default.
 */
export const FORMATIONS = {
  five_a_side: ['1-2-1-1', '1-1-2-1', '1-2-0-2', '1-1-1-2'],
  eleven_a_side: ['1-4-3-3', '1-4-4-2', '1-3-5-2', '1-3-4-3', '1-5-3-2'],
} as const satisfies Record<GameFormat, readonly string[]>;

export type Formation = (typeof FORMATIONS)[GameFormat][number];
export const ALL_FORMATIONS = [...new Set(Object.values(FORMATIONS).flat())] as Formation[];

/** How many players a formation puts in each position, e.g. '1-2-1-1' → { GK: 1, DEF: 2, MID: 1, FWD: 1 }. */
export function formationSlots(formation: string): Record<Position, number> {
  const [GK, DEF, MID, FWD] = formation.split('-').map(Number);
  return { GK, DEF, MID, FWD };
}

const DAY = 24 * 60 * 60 * 1000;

/** The Monday (UTC, YYYY-MM-DD) of the week containing `date`. Weeks run Monday 00:00 to Monday 00:00 UTC. */
export function weekStartOf(date: Date): string {
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const sinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  return new Date(midnight - sinceMonday * DAY).toISOString().slice(0, 10);
}

/** The Monday of the last full week before `now`: what the Monday 09:00 UTC run picks for. */
export function previousWeekStart(now: Date): string {
  return weekStartOf(new Date(Date.parse(weekStartOf(now)) - 7 * DAY));
}

/** [start, end) of the week starting on `weekStart` (a Monday, YYYY-MM-DD). */
export function weekRange(weekStart: string): { start: Date; end: Date } {
  const start = new Date(`${weekStart}T00:00:00.000Z`);
  return { start, end: new Date(start.getTime() + 7 * DAY) };
}

export function isWeekStart(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && weekStartOf(new Date(value)) === value;
}

/** A player's week, as stored when the team was picked. */
export interface TeamOfTheWeekPlayer {
  userId: string;
  name: string;
  image: string | null;
  position: Position;
  /** One line from the model on why they made the team. */
  reason: string;
  /** Overall rating (1–5 stars average) when picked, or null if unrated. */
  overall: number | null;
  games: number;
  wins: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  motm: number;
}

/** GET /api/team-of-the-week/latest and GET /api/team-of-the-week?week=YYYY-MM-DD */
export interface TeamOfTheWeek {
  /** Monday, YYYY-MM-DD (UTC). */
  weekStart: string;
  format: GameFormat;
  formation: Formation;
  summary: string;
  /** The OpenAI model that picked the team. */
  model: string;
  /** ISO 8601 */
  createdAt: string;
  /** GK first, then DEF, MID, FWD. */
  players: TeamOfTheWeekPlayer[];
}

/** POST /api/admin/team-of-the-week: the request is queued for the Inngest job. */
export interface TeamOfTheWeekRequested {
  weekStart: string;
  eventId: string;
  status: 'queued';
}
