import { NonRetriableError } from 'inngest';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { config } from '../config';
import { type SelectionInput, TeamSelectionSchema } from './selection';
import type { SelectorAnswer, TeamSelector } from './team-selector';

export const SYSTEM_PROMPT = `You pick the Team of the Week for a five- and eleven-a-side football club.

You get the week's format, the team size, the allowed formations (written GK-DEF-MID-FWD) and every player who played that week. Each player has star ratings from teammates (1 to 5: an overall, category averages and attribute averages; null means unrated) and their week: games, wins, draws, losses, goals, assists, clean sheets and man-of-the-match awards.

Rules:
- Pick exactly teamSize players, each once, using only userIds from the candidates.
- Pick the highest-rated players. Use the week's results (wins, goals, assists, clean sheets, MOTM) to break ties between players with similar ratings, and to place unrated players.
- Choose one formation from the allowed list and give each player a position (GK, DEF, MID or FWD) so the counts match it exactly. Suit positions to the attributes: defending for DEF and GK, passing and dribbling for MID, shooting and pace for FWD.
- Give each player a one-line reason, under 20 words, that cites their rating or their week.
- Write a summary of the team in two sentences at most.`;

/** Picks the team with OpenAI's Responses API and Structured Outputs (a zod schema). */
export class OpenAITeamSelector implements TeamSelector {
  private client?: OpenAI;

  async select(input: SelectionInput, problems: string[] = []): Promise<SelectorAnswer> {
    const { apiKey, model } = config.openai;
    if (!apiKey) throw new NonRetriableError('OPENAI_API_KEY is not set, so the Team of the Week cannot be picked');
    this.client ??= new OpenAI({ apiKey });

    const retry = problems.length
      ? `\n\nYour previous answer was rejected for these reasons. Fix every one:\n- ${problems.join('\n- ')}`
      : '';
    const response = await this.client.responses.parse({
      model,
      input: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify(input) + retry },
      ],
      text: { format: zodTextFormat(TeamSelectionSchema, 'team_of_the_week') },
    });
    // null when the model refused or was cut off; throwing lets Inngest retry the step.
    if (!response.output_parsed) throw new Error(`OpenAI returned no team (status ${response.status})`);
    return { output: response.output_parsed, model: response.model };
  }
}
