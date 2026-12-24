import { Injectable } from '@nestjs/common';
import type { DigestTrigger, GameFormat } from '@stark/shared';
import { and, asc, count, desc, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import type { DigestRun } from '../db/schema';

const { digestRuns, games, notificationPreferences, teamMembers, teams, user } = schema;

export const DIGEST_REPOSITORY = Symbol('DigestRepository');

export type DigestWindow = { start: Date; end: Date };
export type DigestGame = {
  id: string;
  name: string;
  format: GameFormat;
  startsAt: Date;
  endsAt: Date;
  maxSquadSize: number;
  teams: { name: string; jerseyColor: string; memberCount: number }[];
};
export type DigestRecipient = { id: string; email: string; name: string };
export type DigestOutcome = { status: 'sent' | 'skipped'; gamesCount: number; recipients: number };

/** Storage for the new-games digest: its runs, the games it announces and who receives it. */
export interface DigestRepository {
  /** window_end of the latest sent or skipped run, or undefined before the first one. */
  lastSuccessfulWindowEnd(): Promise<Date | undefined>;
  /** Opens a running row for this Inngest run. Calling it again for the same run returns the first row. */
  openRun(run: { inngestRunId: string; requestedBy: DigestTrigger; window: DigestWindow }): Promise<DigestRun>;
  /** Games created inside the window that start after its end, soonest first, with their teams. */
  newGames(window: DigestWindow): Promise<DigestGame[]>;
  /** Every user who hasn't turned off new-games emails, in a stable order. */
  recipients(): Promise<DigestRecipient[]>;
  finishRun(id: string, outcome: DigestOutcome): Promise<void>;
  /** Marks the Inngest run's row failed, unless it already finished. */
  failRun(inngestRunId: string): Promise<void>;
  /** Most recent first. */
  listRuns(limit: number): Promise<DigestRun[]>;
}

@Injectable()
export class DrizzleDigestRepository implements DigestRepository {
  async lastSuccessfulWindowEnd() {
    const [last] = await db
      .select({ windowEnd: digestRuns.windowEnd })
      .from(digestRuns)
      .where(inArray(digestRuns.status, ['sent', 'skipped']))
      .orderBy(desc(digestRuns.windowEnd))
      .limit(1);
    return last?.windowEnd;
  }

  async openRun({ inngestRunId, requestedBy, window }: { inngestRunId: string; requestedBy: DigestTrigger; window: DigestWindow }) {
    const [row] = await db
      .insert(digestRuns)
      .values({ inngestRunId, requestedBy, windowStart: window.start, windowEnd: window.end })
      // A no-op update, so RETURNING gives back the existing row on a retry.
      .onConflictDoUpdate({ target: digestRuns.inngestRunId, set: { inngestRunId: sql`excluded.inngest_run_id` } })
      .returning();
    return row;
  }

  async newGames({ start, end }: DigestWindow) {
    const rows = await db
      .select()
      .from(games)
      .where(and(gt(games.createdAt, start), lte(games.createdAt, end), gt(games.startsAt, end)))
      .orderBy(asc(games.startsAt));
    if (!rows.length) return [];

    const teamRows = await db
      .select({ gameId: teams.gameId, name: teams.name, jerseyColor: teams.jerseyColor, memberCount: count(teamMembers.id) })
      .from(teams)
      .leftJoin(teamMembers, eq(teamMembers.teamId, teams.id))
      .where(inArray(teams.gameId, rows.map((g) => g.id)))
      .groupBy(teams.id)
      .orderBy(asc(teams.createdAt), asc(teams.name));

    return rows.map(({ id, name, format, startsAt, endsAt, maxSquadSize }) => ({
      id,
      name,
      format,
      startsAt,
      endsAt,
      maxSquadSize,
      teams: teamRows.filter((t) => t.gameId === id).map(({ gameId: _, ...t }) => t),
    }));
  }

  recipients() {
    return db
      .select({ id: user.id, email: user.email, name: user.name })
      .from(user)
      .leftJoin(notificationPreferences, eq(notificationPreferences.userId, user.id))
      .where(sql`coalesce(${notificationPreferences.newGamesEmail}, true)`)
      .orderBy(asc(user.id));
  }

  async finishRun(id: string, outcome: DigestOutcome) {
    await db.update(digestRuns).set(outcome).where(eq(digestRuns.id, id));
  }

  async failRun(inngestRunId: string) {
    await db
      .update(digestRuns)
      .set({ status: 'failed' })
      .where(and(eq(digestRuns.inngestRunId, inngestRunId), eq(digestRuns.status, 'running')));
  }

  listRuns(limit: number) {
    return db.select().from(digestRuns).orderBy(desc(digestRuns.createdAt)).limit(limit);
  }
}
