import type { SelectionInput } from './selection';

export type SelectorAnswer = {
  /** The model's parsed answer. Checked by validateSelection, so it may be anything. */
  output: unknown;
  /** The model that answered. */
  model: string;
};

/**
 * Picks a team from the input with an LLM. `problems` are the checks the previous answer failed,
 * so the model can fix them on its one retry. Implemented by OpenAITeamSelector; FakeTeamSelector in tests.
 */
export interface TeamSelector {
  select(input: SelectionInput, problems?: string[]): Promise<SelectorAnswer>;
}

export const TEAM_SELECTOR = Symbol('TeamSelector');
