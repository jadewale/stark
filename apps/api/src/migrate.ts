// Runs as Fly's release_command before new machines start. Uses the direct (unpooled) URL when set.
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL, max: 1 });
  await migrate(drizzle(pool), { migrationsFolder: path.join(__dirname, '..', 'drizzle') });
  await pool.end();
  console.log('migrations applied');
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
