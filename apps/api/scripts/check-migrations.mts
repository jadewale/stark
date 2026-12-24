// Guards against drizzle migration collisions between branches.
//
// Drizzle's migrator only applies a migration whose journal `when` is newer than the last one applied.
// So a branch that generated its migration before main gained another one can merge and be skipped
// in prod without an error. This fails CI when:
//   - the journal's idx values aren't 0, 1, 2, ...; tags repeat; a tag's number doesn't match its idx;
//     or `when` doesn't strictly increase
//   - a journal entry has no .sql file, or a .sql file has no journal entry
//   - the base branch's journal isn't an unchanged prefix of this one (the branch is missing main's
//     migrations or rewrote one of them)
//
//   node apps/api/scripts/check-migrations.mts [baseRef]   # from anywhere in the repo; baseRef defaults to origin/main
//
// Fix a failure: rebase on main, delete your generated migration (its .sql, its snapshot and its
// journal entry), and run `pnpm --filter api db:generate` again.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';

export type JournalEntry = { idx: number; version: string; when: number; tag: string; breakpoints: boolean };
export type Journal = { version: string; dialect: string; entries: JournalEntry[] };

const JOURNAL_PATH = 'apps/api/drizzle/meta/_journal.json';

/** Problems within one journal, plus its match against the .sql files when given. */
export function checkJournal(journal: Journal, sqlFiles?: string[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();

  journal.entries.forEach((entry, i) => {
    if (entry.idx !== i) errors.push(`entry ${i} (${entry.tag}) has idx ${entry.idx}, expected ${i}`);
    if (seen.has(entry.tag)) errors.push(`tag ${entry.tag} appears more than once`);
    seen.add(entry.tag);

    const number = Number.parseInt(entry.tag, 10);
    if (number !== entry.idx) errors.push(`tag ${entry.tag} is numbered ${number} but has idx ${entry.idx}`);

    const prev = journal.entries[i - 1];
    if (prev && !(entry.when > prev.when)) {
      errors.push(`${entry.tag} has when ${entry.when}, not after ${prev.tag} (${prev.when}); drizzle would skip it`);
    }
  });

  if (sqlFiles) {
    const files = new Set(sqlFiles.map((f) => f.replace(/\.sql$/, '')));
    for (const entry of journal.entries) {
      if (!files.has(entry.tag)) errors.push(`${entry.tag} is in the journal but ${entry.tag}.sql is missing`);
    }
    for (const file of files) {
      if (!seen.has(file)) errors.push(`${file}.sql has no journal entry`);
    }
  }
  return errors;
}

/** Problems with `journal` extending `base`: every base entry must be present, unchanged and in order. */
export function checkExtendsBase(journal: Journal, base: Journal): string[] {
  const errors: string[] = [];
  base.entries.forEach((baseEntry, i) => {
    const entry = journal.entries[i];
    if (!entry) {
      errors.push(`missing base migration ${baseEntry.tag}: rebase on the base branch`);
    } else if (JSON.stringify(entry) !== JSON.stringify(baseEntry)) {
      errors.push(
        `entry ${i} is ${entry.tag} (when ${entry.when}) but the base branch has ${baseEntry.tag} (when ${baseEntry.when}): ` +
          'rebase, delete your migration and run `pnpm --filter api db:generate` again',
      );
    }
  });
  return errors;
}

function readBaseJournal(repoRoot: string, baseRef: string): Journal | undefined {
  try {
    const text = execFileSync('git', ['show', `${baseRef}:${JOURNAL_PATH}`], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return JSON.parse(text) as Journal;
  } catch (err) {
    const stderr = String((err as { stderr?: unknown }).stderr ?? '');
    // The base has no migrations yet: nothing to extend.
    if (/does not exist|exists on disk, but not in/.test(stderr)) return undefined;
    throw new Error(`could not read ${JOURNAL_PATH} at ${baseRef}: ${stderr.trim() || String(err)}`);
  }
}

function main() {
  const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const baseRef = process.argv[2] ?? 'origin/main';
  const journalFile = path.join(repoRoot, JOURNAL_PATH);
  if (!existsSync(journalFile)) {
    console.log('migrations: no journal, nothing to check');
    return;
  }

  const journal = JSON.parse(readFileSync(journalFile, 'utf8')) as Journal;
  const sqlFiles = readdirSync(path.dirname(path.dirname(journalFile))).filter((f) => f.endsWith('.sql'));
  const errors = checkJournal(journal, sqlFiles);
  const base = readBaseJournal(repoRoot, baseRef);
  if (base) errors.push(...checkExtendsBase(journal, base));

  if (errors.length) {
    console.error(`Migration journal problems (${JOURNAL_PATH}, compared with ${baseRef}):`);
    for (const e of errors) console.error(`  - ${e}`);
    console.error('See AGENTS.md → Database.');
    process.exit(1);
  }
  console.log(`migrations: ok (${journal.entries.length} entries, extends ${baseRef})`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(import.meta.filename)) main();
