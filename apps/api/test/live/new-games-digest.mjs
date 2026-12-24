// Live check of the new-games digest: a running API, the Inngest dev server it's synced to, Resend,
// and a database whose subscribed users are all Resend test inboxes (@resend.dev). Not part of CI.
// The run emails every subscribed user, so the script refuses to start if any other address would get one.
// Seeds its own users and game, and deletes them afterwards.
//
//   npx inngest-cli dev -u http://localhost:3001/api/inngest      # Inngest dev server (default :8288)
//   cd apps/api && node --env-file=.env test/live/new-games-digest.mjs [apiUrl] [inngestUrl]
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';

const api = process.argv[2] ?? 'http://localhost:3001';
const inngestUrl = process.argv[3] ?? 'http://localhost:8288';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const tag = randomBytes(4).toString('hex');
const admin = { 'x-admin-key': process.env.ADMIN_API_KEY };
const userIds = [];
let gameId;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (url, init) => (await fetch(url, init)).json();

async function subscribedOutsideResend() {
  const { rows } = await pool.query(
    `select u.email from "user" u left join notification_preferences p on p.user_id = u.id
     where coalesce(p.new_games_email, true) and u.email not like '%@resend.dev'`,
  );
  return rows.map((r) => r.email);
}

async function createUser(label, { subscribed = true } = {}) {
  const id = randomUUID();
  userIds.push(id);
  const email = `delivered+digest-${tag}-${label}@resend.dev`;
  await pool.query('insert into "user" (id, name, email) values ($1, $2, $3)', [id, `Live ${label}`, email]);
  if (!subscribed) await pool.query('insert into notification_preferences (user_id, new_games_email) values ($1, false)', [id]);
  return { id, email };
}

async function createGame() {
  const { rows } = await pool.query(
    `insert into games (name, format, max_squad_size, starts_at, ends_at)
     values ($1, 'five_a_side', 7, date_trunc('hour', now()) + interval '7 days 3 hours', date_trunc('hour', now()) + interval '7 days 4 hours')
     returning id`,
    [`Live digest ${tag}`],
  );
  gameId = rows[0].id;
  await pool.query(`insert into teams (game_id, name, jersey_color) values ($1, 'Reds', 'red'), ($1, 'Blues', 'blue')`, [gameId]);
}

/** Asks for a digest over HTTP and waits for its Inngest run to finish; returns the run's output. */
async function requestDigest() {
  const res = await fetch(`${api}/api/admin/notifications/new-games`, { method: 'POST', headers: admin });
  assert.equal(res.status, 202);
  const { eventId } = await res.json();
  for (let i = 0; i < 120; i++) {
    const run = (await getJson(`${inngestUrl}/v1/events/${eventId}/runs`)).data?.[0];
    if (run?.status === 'Failed') throw new Error(`digest run ${run.run_id} failed`);
    if (run?.status === 'Completed') return { eventId, output: run.output };
    await sleep(500);
  }
  throw new Error(`digest run for event ${eventId} did not finish`);
}

/** Emails Resend accepted for this run's inboxes. Needs a full-access RESEND_API_KEY. */
async function resendEmails() {
  const res = await fetch('https://api.resend.com/emails?limit=100', { headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}` } });
  if (!res.ok) return undefined;
  return (await res.json()).data.filter((e) => e.to.some((to) => to.includes(`digest-${tag}-`)));
}

const unsubscribeToken = (userId) => {
  const key = createHmac('sha256', process.env.BETTER_AUTH_SECRET).update('stark/unsubscribe-token').digest();
  return `${userId}.${createHmac('sha256', key).update(userId).digest('base64url')}`;
};

try {
  const outside = await subscribedOutsideResend();
  assert.deepEqual(outside, [], `refusing to run: these subscribed users would get a real email: ${outside.join(', ')}`);

  // Clear the window: anything added before now has had its digest.
  const first = await requestDigest();
  console.log('warm-up run', first.output);

  const ada = await createUser('ada');
  const alan = await createUser('alan');
  await createUser('grace', { subscribed: false });
  await createGame();

  const sent = await requestDigest();
  console.log('digest run', sent.output);
  assert.equal(sent.output.status, 'sent');
  assert.equal(sent.output.gamesCount, 1);
  assert.equal(sent.output.recipients, 2, 'one email per subscribed user, none for the opted-out one');

  const runs = await getJson(`${api}/api/admin/notifications/digest-runs?limit=1`, { headers: admin });
  assert.deepEqual(
    { id: runs[0].id, status: runs[0].status, requestedBy: runs[0].requestedBy },
    { id: sent.output.runId, status: 'sent', requestedBy: 'admin' },
  );

  const empty = await requestDigest();
  console.log('no new games run', empty.output);
  assert.equal(empty.output.status, 'skipped');

  await sleep(3000);
  const emails = await resendEmails();
  if (emails) {
    console.log('resend', emails.map((e) => ({ to: e.to, subject: e.subject, last_event: e.last_event })));
    assert.deepEqual(emails.map((e) => e.to[0]).sort(), [ada.email, alan.email].sort(), 'exactly one email per subscribed user');
    assert.ok(emails.every((e) => e.subject === 'A new game on Stark'));
  } else {
    console.log('resend: this key cannot list emails; check the Resend dashboard for', ada.email, alan.email);
  }

  const unsub = await fetch(`${api}/api/notifications/unsubscribe?token=${encodeURIComponent(unsubscribeToken(ada.id))}`, { redirect: 'manual' });
  assert.equal(unsub.status, 303);
  console.log('unsubscribe redirects to', unsub.headers.get('location'));
  const { rows } = await pool.query('select new_games_email from notification_preferences where user_id = $1', [ada.id]);
  assert.equal(rows[0].new_games_email, false);

  console.log('live digest check passed');
} finally {
  if (gameId) await pool.query('delete from games where id = $1', [gameId]);
  if (userIds.length) await pool.query('delete from "user" where id = any($1)', [userIds]);
  await pool.end();
}
