// Live check of the queued join: a running API, the Inngest dev server it's synced to, and a real
// database. Not part of CI (it needs the dev server); run it before shipping changes to the queue.
// Seeds its own users, sessions, game and teams, and deletes them afterwards.
//
//   npx inngest-cli dev -u http://localhost:3001/api/inngest      # Inngest dev server (default :8288)
//   cd apps/api && node --env-file=.env test/live/join-queue.mjs [apiUrl] [inngestUrl]
import assert from 'node:assert/strict';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import pg from 'pg';

const api = process.argv[2] ?? 'http://localhost:3001';
const inngestUrl = process.argv[3] ?? 'http://localhost:8288';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
const runId = randomBytes(4).toString('hex'); // tags this run's rows (user names, game name)
const userIds = [];
let gameId;

// Same format Better Auth uses for its signed session cookie (better-call signCookieValue).
async function signedCookie(token) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(process.env.BETTER_AUTH_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = Buffer.from(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(token))).toString('base64');
  return `better-auth.session_token=${encodeURIComponent(`${token}.${sig}`)}`;
}

async function createUser(label, { withSession = true } = {}) {
  const id = randomUUID();
  userIds.push(id);
  await pool.query('insert into "user" (id, name, email) values ($1, $2, $3)', [id, `E2E ${runId} ${label}`, `e2e-${runId}-${label}@example.test`]);
  if (!withSession) return { id };
  const token = randomBytes(24).toString('hex');
  await pool.query(
    `insert into session (id, token, user_id, expires_at) values ($1, $2, $3, now() + interval '1 hour')`,
    [randomUUID(), token, id],
  );
  return { id, cookie: await signedCookie(token) };
}

async function call(user, method, path) {
  const res = await fetch(`${api}/api${path}`, { method, headers: user ? { cookie: user.cookie } : {} });
  const body = res.status === 204 ? null : await res.json();
  return { status: res.status, body };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (url) => (await fetch(url)).json();

async function gql(query, variables) {
  const res = await fetch(`${inngestUrl}/v0/gql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  return (await res.json()).data;
}

/** Waits for the Inngest run that handled this join request; returns its outcome and step spans. */
async function settled(requestId) {
  for (let i = 0; i < 120; i++) {
    const { data: events } = await getJson(`${inngestUrl}/v1/events?name=game%2Fjoin-requested&limit=100`);
    const event = events.find((e) => e.data.requestId === requestId);
    const runId = event && (await getJson(`${inngestUrl}/v1/events/${event.id}/runs`)).data?.[0]?.run_id;
    if (runId) {
      const { runTrace } = await gql(
        `query($id: String!) { runTrace(runID: $id) { status outputID childrenSpans { name startedAt endedAt } } }`,
        { id: runId },
      );
      if (runTrace?.status === 'FAILED') throw new Error(`run for ${requestId} failed`);
      if (runTrace?.status === 'COMPLETED') {
        const { runTraceSpanOutputByID: out } = await gql(
          `query($id: String!) { runTraceSpanOutputByID(outputID: $id) { data } }`,
          { id: runTrace.outputID },
        );
        const step = runTrace.childrenSpans.find((s) => s.name === 'join-team');
        return {
          outcome: JSON.parse(out.data).outcome,
          joinStep: { start: Date.parse(step.startedAt), end: Date.parse(step.endedAt) },
        };
      }
    }
    await sleep(250);
  }
  throw new Error(`join request ${requestId} did not settle`);
}

/** Requests a join and waits for its outcome. */
async function join(user, gid, teamId) {
  const res = await call(user, 'POST', `/games/${gid}/teams/${teamId}/join`);
  assert.equal(res.status, 202);
  assert.equal(res.body.status, 'queued');
  return settled(res.body.requestId);
}

const myGame = async (user) => (await call(user, 'GET', '/games')).body.find((g) => g.id === gameId);

async function main() {
  assert.equal((await call(null, 'GET', '/games')).status, 401, 'signed-out list is 401');

  const alice = await createUser('alice');
  const racers = [];
  for (const name of ['bob', 'cara', 'dev', 'eve', 'finn']) racers.push(await createUser(name));
  const fillers = [];
  for (let i = 0; i < 4; i++) fillers.push(await createUser(`filler${i}`, { withSession: false }));

  // Far future, on a random 3-hour slot, so it can't clash with real games (games_two_hours_apart).
  const startsAt = new Date(Date.UTC(2099, 0, 1) + randomInt(0, 500_000) * 3 * 3600_000);
  const endsAt = new Date(startsAt.getTime() + 3600_000);
  ({ rows: [{ id: gameId }] } = await pool.query(
    `insert into games (name, format, max_squad_size, starts_at, ends_at) values ($1, 'five_a_side', 5, $2, $3) returning id`,
    [`E2E ${runId}`, startsAt, endsAt],
  ));
  const { rows: teamRows } = await pool.query(
    `insert into teams (game_id, name, jersey_color) values ($1, 'Reds', '#d32f2f'), ($1, 'Blues', '#1565c0') returning id, name`,
    [gameId],
  );
  const red = teamRows.find((t) => t.name === 'Reds').id;
  const blue = teamRows.find((t) => t.name === 'Blues').id;

  let game = await myGame(alice);
  assert.ok(game, 'upcoming game is listed');
  assert.equal(game.myTeamId, null);
  assert.deepEqual(game.teams.map((t) => [t.name, t.memberCount]), [['Blues', 0], ['Reds', 0]]);
  console.log('ok  list shows the game, both teams empty');

  assert.equal((await join(alice, gameId, red)).outcome, 'joined');
  game = await myGame(alice);
  assert.equal(game.myTeamId, red);
  assert.equal(game.teams.find((t) => t.id === red).memberCount, 1);
  console.log('ok  join -> 202 queued, then joined; list shows my team and 1 / 5');

  assert.equal((await join(alice, gameId, blue)).outcome, 'already_on_team');
  assert.equal((await myGame(alice)).myTeamId, red);
  console.log('ok  join another team in the same game -> already_on_team, membership unchanged');

  assert.equal((await join(alice, gameId, red)).outcome, 'joined');
  assert.equal((await myGame(alice)).teams.find((t) => t.id === red).memberCount, 1);
  console.log('ok  joining my own team again is a no-op success (safe for retried jobs)');

  for (const f of fillers) {
    await pool.query('insert into team_members (game_id, user_id, team_id) values ($1, $2, $3)', [gameId, f.id, red]);
  }
  assert.equal((await join(racers[0], gameId, red)).outcome, 'team_full');
  console.log('ok  joining a full team (5 / 5) -> team_full');

  // Blues gets 4 of 5, then five players request the last spot at the same moment.
  await pool.query('update team_members set team_id = $1 where game_id = $2 and user_id <> $3', [blue, gameId, alice.id]);
  const accepted = await Promise.all(racers.map((u) => call(u, 'POST', `/games/${gameId}/teams/${blue}/join`)));
  assert.deepEqual(accepted.map((r) => r.status), [202, 202, 202, 202, 202]);
  const results = await Promise.all(accepted.map((r) => settled(r.body.requestId)));
  const outcomes = results.map((r) => r.outcome);
  assert.deepEqual([...outcomes].sort(), ['joined', 'team_full', 'team_full', 'team_full', 'team_full']);
  assert.equal((await myGame(alice)).teams.find((t) => t.id === blue).memberCount, 5);
  console.log(`ok  five players race for the last spot -> ${outcomes.join(', ')}; squad stays at 5`);
  console.log(`    request ids: ${accepted.map((r) => r.body.requestId).join(' ')}`);

  const spans = results.map((r) => r.joinStep).sort((a, b) => a.start - b.start);
  for (let i = 1; i < spans.length; i++) {
    assert.ok(spans[i].start >= spans[i - 1].end, `join-team steps overlap: ${JSON.stringify(spans)}`);
  }
  const t0 = spans[0].start;
  console.log(`ok  join-team steps ran one at a time: ${spans.map((s) => `[${s.start - t0}-${s.end - t0}ms]`).join(' ')}`);

  await pool.query('delete from teams where id = $1', [red]);
  assert.equal((await join(racers[1], gameId, red)).outcome, 'team_not_found');
  console.log('ok  team deleted before the job ran -> team_not_found (sent as "Game not available")');

  assert.equal((await call(alice, 'DELETE', `/games/${gameId}/membership`)).status, 204);
  assert.equal((await myGame(alice)).myTeamId, null);
  assert.equal((await call(alice, 'DELETE', `/games/${gameId}/membership`)).status, 204, 'leave is idempotent');
  console.log('ok  leave, then leave again (no-op) -> 204');

  assert.equal((await call(alice, 'POST', `/games/${gameId}/teams/not-a-uuid/join`)).status, 400);
  console.log('ok  malformed id -> 400');
}

try {
  await main();
  console.log('all passed');
} finally {
  if (gameId) await pool.query('delete from games where id = $1', [gameId]); // cascades teams and members
  if (userIds.length) await pool.query('delete from "user" where id = any($1)', [userIds]); // cascades sessions
  await pool.end();
}
