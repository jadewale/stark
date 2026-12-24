import { EVENTS, type EventPayloads, previousWeekStart, weekRange } from '@stark/shared';
import { cron, eventType, NonRetriableError, staticSchema } from 'inngest';
import { inngest } from '../inngest/client';
import type { PlayersRepository } from '../players/players.repository';
import { buildSelectionInput, byPosition, type SelectionCheck, type SelectionInput, type TeamSelection, validateSelection } from './selection';
import type { TeamOfTheWeekRepository } from './team-of-the-week.repository';
import type { SelectorAnswer, TeamSelector } from './team-selector';

export type TeamOfTheWeekDeps = { repo: TeamOfTheWeekRepository; ratings: Pick<PlayersRepository, 'attributeAverages'>; selector: TeamSelector };
let deps: TeamOfTheWeekDeps | undefined;

/** Inngest functions are module values created before Nest boots, so TeamOfTheWeekModule provides these at startup. */
export function provideTeamOfTheWeekDeps(d: TeamOfTheWeekDeps) {
  deps = d;
}

/** The part of Inngest's `step` this function uses, so tests can run it without Inngest. */
export type Steps = { run<T>(id: string, fn: () => T | Promise<T>): Promise<unknown> };

export type PickOutcome =
  | { status: 'picked'; weekStart: string; formation: string; model: string }
  | { status: 'already_picked'; weekStart: string }
  | { status: 'not_enough_players'; weekStart: string; players: number; needed: number };

type Loaded = { status: 'ready'; input: SelectionInput } | Exclude<PickOutcome, { status: 'picked' }>;

/**
 * Picks and stores one week's team. Each stage is its own step, so a retry resumes where it failed:
 * load the input, ask the model (the only OpenAI call), check its answer, and store it. An answer that
 * fails the checks gets one more model call with the problems listed; a second bad answer fails the run.
 */
export async function pickTeamOfTheWeek({ repo, ratings, selector }: TeamOfTheWeekDeps, weekStart: string, step: Steps): Promise<PickOutcome> {
  const loaded = (await step.run('load-input', async (): Promise<Loaded> => {
    if (await repo.find(weekStart)) return { status: 'already_picked', weekStart };
    const { start, end } = weekRange(weekStart);
    const week = await repo.weekData(start, end);
    const userIds = [...new Set(week.appearances.map((a) => a.userId))];
    const input = buildSelectionInput(weekStart, week, await ratings.attributeAverages(userIds));
    if (input.candidates.length < input.teamSize) {
      return { status: 'not_enough_players', weekStart, players: input.candidates.length, needed: input.teamSize };
    }
    return { status: 'ready', input };
  })) as Loaded;
  if (loaded.status !== 'ready') return loaded;
  const { input } = loaded;

  let answer = (await step.run('select-team', () => selector.select(input))) as SelectorAnswer;
  const first = (await step.run('validate', () => validateSelection(input, answer.output))) as SelectionCheck;
  let selection: TeamSelection;
  if (first.ok) {
    selection = first.selection;
  } else {
    answer = (await step.run('select-team-retry', () => selector.select(input, first.errors))) as SelectorAnswer;
    selection = (await step.run('validate-retry', () => {
      const second = validateSelection(input, answer.output);
      if (!second.ok) throw new NonRetriableError(`The model picked an invalid team twice: ${second.errors.join('; ')}`);
      return second.selection;
    })) as TeamSelection;
  }

  await step.run('store', () => {
    const byId = new Map(input.candidates.map((c) => [c.userId, c]));
    return repo.save({
      weekStart,
      format: input.format,
      formation: selection.formation,
      summary: selection.summary,
      model: answer.model,
      players: byPosition(selection.players).map((p) => {
        const c = byId.get(p.userId)!;
        const { games, wins, goals, assists, cleanSheets, motm, overall } = c;
        return { userId: p.userId, position: p.position, reason: p.reason, overall, games, wins, goals, assists, cleanSheets, motm };
      }),
    });
  });
  return { status: 'picked', weekStart, formation: selection.formation, model: answer.model };
}

const requested = eventType(EVENTS.teamOfWeekRequested, {
  schema: staticSchema<EventPayloads[typeof EVENTS.teamOfWeekRequested]>(),
});

/**
 * Mondays 09:00 UTC for the previous Mon–Sun, or on request for any week. One run at a time; a week
 * already stored is skipped, and the request endpoint sends one event id per week, so each week is picked once.
 */
export const teamOfTheWeekFunction = inngest.createFunction(
  { id: 'team-of-the-week', triggers: [cron('TZ=UTC 0 9 * * 1'), requested], concurrency: { limit: 1 }, retries: 2 },
  async ({ event, step }) => {
    if (!deps) throw new Error('team-of-the-week ran before TeamOfTheWeekModule provided its dependencies');
    const weekStart = event.name === EVENTS.teamOfWeekRequested ? (event.data as { weekStart: string }).weekStart : previousWeekStart(new Date(event.ts ?? Date.now()));
    return pickTeamOfTheWeek(deps, weekStart, step);
  },
);
