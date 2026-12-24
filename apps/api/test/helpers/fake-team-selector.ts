import { formationSlots, POSITIONS } from '@stark/shared';
import type { SelectionInput } from '../../src/team-of-the-week/selection';
import type { SelectorAnswer, TeamSelector } from '../../src/team-of-the-week/team-selector';

/**
 * Deterministic TeamSelector: the first teamSize candidates (highest rated) in the first allowed
 * formation, GK first. Queue raw outputs in `answers` to return those instead, one per call.
 */
export class FakeTeamSelector implements TeamSelector {
  answers: unknown[] = [];
  calls: { input: SelectionInput; problems?: string[] }[] = [];

  async select(input: SelectionInput, problems?: string[]): Promise<SelectorAnswer> {
    this.calls.push({ input, problems });
    if (this.answers.length) return { output: this.answers.shift(), model: 'fake-model' };
    return { output: pick(input), model: 'fake-model' };
  }
}

export function pick(input: SelectionInput) {
  const formation = input.formations[0];
  const slots = formationSlots(formation);
  const positions = POSITIONS.flatMap((p) => Array<typeof p>(slots[p]).fill(p));
  return {
    formation,
    summary: 'The best-rated players of the week.',
    players: input.candidates.slice(0, input.teamSize).map((c, i) => ({ userId: c.userId, position: positions[i], reason: `Rated ${c.overall}` })),
  };
}

/** Runs step callbacks at once and records their ids, like Inngest on a first, failure-free run. */
export function fakeStep() {
  const ids: string[] = [];
  return {
    ids,
    async run<T>(id: string, fn: () => T | Promise<T>) {
      ids.push(id);
      // Inngest hands back the JSON round-trip of a step's result.
      const value = await fn();
      return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    },
  };
}
