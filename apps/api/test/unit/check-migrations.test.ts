import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkExtendsBase, checkJournal, type Journal } from '../../scripts/check-migrations.mjs';

const SCRIPT = path.resolve(__dirname, '../../scripts/check-migrations.mts');
const fixture = (name: string): Journal =>
  JSON.parse(readFileSync(path.join(__dirname, '../fixtures/migrations', `${name}.json`), 'utf8'));
const sqlFor = (j: Journal) => j.entries.map((e) => `${e.tag}.sql`);

describe('checkJournal', () => {
  it('accepts a sequential journal whose entries all have .sql files', () => {
    const j = fixture('valid-extends-base');
    expect(checkJournal(j, sqlFor(j))).toEqual([]);
  });

  it('rejects a gap in idx and a tag number that does not match its idx', () => {
    const errors = checkJournal(fixture('bad-idx'));
    expect(errors).toContainEqual(expect.stringContaining('has idx 2, expected 1'));
  });

  it('rejects a duplicate tag', () => {
    const errors = checkJournal(fixture('duplicate-tag'));
    expect(errors).toContainEqual(expect.stringContaining('tag 0000_init appears more than once'));
    expect(errors).toContainEqual(expect.stringContaining('numbered 0 but has idx 1'));
  });

  it('rejects a when that does not strictly increase, since drizzle would skip that migration', () => {
    expect(checkJournal(fixture('when-not-increasing'))).toEqual([
      expect.stringMatching(/0002_game_results has when 1798090000000, not after 0001_player_ratings .*drizzle would skip it/),
    ]);
  });

  it('rejects a branch that renumbered its migration after rebasing but kept the stale when', () => {
    expect(checkJournal(fixture('rebased-but-stale-when'))).toEqual([expect.stringContaining('0002_mcp_tokens has when')]);
  });

  it('rejects journal entries without .sql files and .sql files without entries', () => {
    const j = fixture('base');
    expect(checkJournal(j, ['0000_init.sql', '0001_stray.sql'])).toEqual([
      '0001_player_ratings is in the journal but 0001_player_ratings.sql is missing',
      '0001_stray.sql has no journal entry',
    ]);
  });
});

describe('checkExtendsBase', () => {
  const base = fixture('base');

  it('accepts a journal that adds entries after the base', () => {
    expect(checkExtendsBase(fixture('valid-extends-base'), base)).toEqual([]);
    expect(checkExtendsBase(base, base)).toEqual([]);
  });

  it('rejects a stale branch whose 0001 collides with the base 0001', () => {
    expect(checkExtendsBase(fixture('stale-branch'), base)).toEqual([
      expect.stringMatching(/entry 1 is 0001_mcp_tokens .* but the base branch has 0001_player_ratings .*db:generate/),
    ]);
  });

  it('rejects a branch that changed a base entry', () => {
    expect(checkExtendsBase(fixture('rewrote-base'), base)).toHaveLength(1);
  });

  it('rejects a branch that is missing base migrations', () => {
    const behind: Journal = { ...base, entries: base.entries.slice(0, 1) };
    expect(checkExtendsBase(behind, base)).toEqual(['missing base migration 0001_player_ratings: rebase on the base branch']);
  });
});

describe('check-migrations CLI', () => {
  const repos: string[] = [];
  afterEach(() => {
    for (const r of repos.splice(0)) rmSync(r, { recursive: true, force: true });
  });

  // A throwaway git repo: `main` holds the base journal, the working tree holds the branch's.
  function repoWith(baseName: string | null, branchName: string) {
    const repo = mkdtempSync(path.join(tmpdir(), 'check-migrations-'));
    repos.push(repo);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
    const write = (j: Journal) => {
      const dir = path.join(repo, 'apps/api/drizzle');
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(path.join(dir, 'meta'), { recursive: true });
      writeFileSync(path.join(dir, 'meta/_journal.json'), JSON.stringify(j));
      for (const f of sqlFor(j)) writeFileSync(path.join(dir, f), '-- sql\n');
    };
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@example.test');
    git('config', 'user.name', 'test');
    if (baseName) write(fixture(baseName));
    else writeFileSync(path.join(repo, 'README'), 'x');
    git('add', '-A');
    git('commit', '-qm', 'base');
    write(fixture(branchName));
    return spawnSync(process.execPath, [SCRIPT, 'main'], { cwd: repo, encoding: 'utf8' });
  }

  it('passes when the branch extends main', () => {
    const run = repoWith('base', 'valid-extends-base');
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('migrations: ok (3 entries, extends main)');
  });

  it('fails a stale branch and says how to fix it', () => {
    const run = repoWith('base', 'stale-branch');
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('but the base branch has 0001_player_ratings');
  });

  it('checks only the journal itself when main has no migrations yet', () => {
    expect(repoWith(null, 'base').status).toBe(0);
    expect(repoWith(null, 'when-not-increasing').status).toBe(1);
  });
});
