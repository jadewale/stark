import type { DigestTrigger } from '@stark/shared';
import type { DigestRun } from '../../src/db/schema';
import type {
  DigestGame,
  DigestOutcome,
  DigestRecipient,
  DigestRepository,
  DigestWindow,
} from '../../src/notifications/digest.repository';

/** Digest storage in memory. Seed `games` (with createdAt) and `users`; read back `runs`. */
export class FakeDigestRepository implements DigestRepository {
  runs: DigestRun[] = [];
  games: (DigestGame & { createdAt: Date })[] = [];
  users: (DigestRecipient & { newGamesEmail?: boolean })[] = [];

  async lastSuccessfulWindowEnd() {
    const ends = this.runs.filter((r) => r.status === 'sent' || r.status === 'skipped').map((r) => r.windowEnd.getTime());
    return ends.length ? new Date(Math.max(...ends)) : undefined;
  }

  async openRun({ inngestRunId, requestedBy, window }: { inngestRunId: string; requestedBy: DigestTrigger; window: DigestWindow }) {
    const existing = this.runs.find((r) => r.inngestRunId === inngestRunId);
    if (existing) return existing;
    const run: DigestRun = {
      id: `run-${this.runs.length + 1}`,
      inngestRunId,
      requestedBy,
      status: 'running',
      windowStart: window.start,
      windowEnd: window.end,
      gamesCount: 0,
      recipients: 0,
      createdAt: window.end,
      updatedAt: window.end,
    };
    this.runs.push(run);
    return run;
  }

  async newGames({ start, end }: DigestWindow) {
    return this.games
      .filter((g) => g.createdAt > start && g.createdAt <= end && g.startsAt > end)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      .map(({ createdAt: _, ...g }) => g);
  }

  async recipients() {
    return this.users.filter((u) => u.newGamesEmail !== false).map(({ id, email, name }) => ({ id, email, name }));
  }

  async finishRun(id: string, outcome: DigestOutcome) {
    Object.assign(this.runs.find((r) => r.id === id)!, outcome);
  }

  async failRun(inngestRunId: string) {
    const run = this.runs.find((r) => r.inngestRunId === inngestRunId && r.status === 'running');
    if (run) run.status = 'failed';
  }

  async listRuns(limit: number) {
    return [...this.runs].reverse().slice(0, limit);
  }
}
