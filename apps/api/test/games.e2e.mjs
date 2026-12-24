// End-to-end check of the player games API against a running API and its real database.
// Seeds its own users, sessions, game and teams, and deletes them afterwards.
//
//   cd apps/api && node --env-file=.env test/games.e2e.mjs [http://localhost:3001]
import assert from 'node:assert/strict';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import pg from 'pg';

const api = process.argv[2] ?? 'http://localhost:3001';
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

const myGame = async (user) => (await call(user, 'GET', '/games')).body.find((g) => g.id === gameId);

async function main() {
  assert.equal((await call(null, 'GET', '/games')).status, 401, 'signed-out list is 401');

  const [alice, bob, cara] = [await createUser('alice'), await createUser('bob'), await createUser('cara')];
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
  assert.equal(game.maxSquadSize, 5);
  assert.equal(game.myTeamId, null);
  assert.deepEqual(game.teams.map((t) => [t.name, t.jerseyColor, t.memberCount]), [['Blues', '#1565c0', 0], ['Reds', '#d32f2f', 0]]);
  console.log('ok  list shows the game, both teams empty');

  assert.equal((await call(alice, 'POST', `/games/${gameId}/teams/${red}/join`)).status, 204);
  game = await myGame(alice);
  assert.equal(game.myTeamId, red);
  assert.equal(game.teams.find((t) => t.id === red).memberCount, 1);
  assert.equal((await myGame(bob)).myTeamId, null, "myTeamId is per user");
  console.log('ok  join, then list shows my team and 1 / 5');

  const second = await call(alice, 'POST', `/games/${gameId}/teams/${blue}/join`);
  assert.equal(second.status, 409);
  assert.match(second.body.message, /already on a team/);
  console.log(`ok  second join in the same game -> 409 "${second.body.message}"`);

  for (const f of fillers) {
    await pool.query('insert into team_members (game_id, user_id, team_id) values ($1, $2, $3)', [gameId, f.id, red]);
  }
  const full = await call(bob, 'POST', `/games/${gameId}/teams/${red}/join`);
  assert.equal(full.status, 409);
  assert.equal(full.body.message, 'Team is full');
  console.log('ok  joining a full team (5 / 5) -> 409 "Team is full"');

  // Blues gets 4 of 5, then Bob and Cara race for the last spot: the row lock lets exactly one in.
  await pool.query('update team_members set team_id = $1 where game_id = $2 and user_id <> $3', [blue, gameId, alice.id]);
  const race = await Promise.all([bob, cara].map((u) => call(u, 'POST', `/games/${gameId}/teams/${blue}/join`)));
  assert.deepEqual(race.map((r) => r.status).sort(), [204, 409], 'one racer wins the last spot');
  assert.equal(race.find((r) => r.status === 409).body.message, 'Team is full');
  assert.equal((await myGame(alice)).teams.find((t) => t.id === blue).memberCount, 5);
  console.log('ok  two players racing for the last spot -> one 204, one 409, squad stays at 5');

  const missing = await call(alice, 'POST', `/games/${gameId}/teams/${randomUUID()}/join`);
  assert.equal(missing.status, 404);
  assert.equal((await call(alice, 'POST', `/games/${gameId}/teams/not-a-uuid/join`)).status, 400);
  console.log('ok  unknown team -> 404, malformed id -> 400');

  assert.equal((await call(alice, 'DELETE', `/games/${gameId}/membership`)).status, 204);
  game = await myGame(alice);
  assert.equal(game.myTeamId, null);
  assert.equal(game.teams.find((t) => t.id === red).memberCount, 0);
  assert.equal((await call(alice, 'DELETE', `/games/${gameId}/membership`)).status, 204, 'leave is idempotent');
  console.log('ok  leave, then leave again (no-op) -> 204');

  assert.equal((await call(alice, 'POST', `/games/${gameId}/teams/${red}/join`)).status, 204);
  console.log('ok  rejoin after leaving');
}

try {
  await main();
  console.log('all passed');
} finally {
  if (gameId) await pool.query('delete from games where id = $1', [gameId]); // cascades teams and members
  if (userIds.length) await pool.query('delete from "user" where id = any($1)', [userIds]); // cascades sessions
  await pool.end();
}
