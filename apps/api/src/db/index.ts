import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { config } from '../config';
import * as schema from './schema';

export const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
// An idle client losing its connection (e.g. Neon closing it) emits 'error' on the pool. Unhandled, that
// crashes the process; the pool drops the client and makes a new one on the next query.
pool.on('error', (err) => console.error('Postgres idle client error:', err.message));
export const db = drizzle(pool, { schema });
export { schema };
