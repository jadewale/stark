import { sql } from 'drizzle-orm';
import { check, integer, pgTable, unique, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './columns';
import { gameResults } from './game-results';
import { teams } from './teams';

/** One team's goals in a result. The repository checks the team belongs to the result's game. */
export const teamScores = pgTable(
  'team_scores',
  {
    ...baseColumns,
    resultId: uuid('result_id').notNull().references(() => gameResults.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    goals: integer('goals').notNull(),
  },
  (t) => [unique('team_scores_result_team').on(t.resultId, t.teamId), check('team_scores_goals_range', sql`${t.goals} between 0 and 99`)],
);

export type TeamScore = typeof teamScores.$inferSelect;
