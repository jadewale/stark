// Integration and e2e tests run against stark_test. Locally DATABASE_URL comes from apps/api/.env.test
// (gitignored); in CI from the TEST_DATABASE_URL secret. Real env vars win over the file.
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterAll } from 'vitest';
import { assertTestDatabase } from '../helpers/test-db-guard';

const envFile = path.join(__dirname, '..', '..', '.env.test');
if (existsSync(envFile)) process.loadEnvFile(envFile);

assertTestDatabase(process.env.DATABASE_URL);

// CI only provides DATABASE_URL. Placeholders keep config.ts happy; no test calls these providers.
const placeholders: Record<string, string> = {
  WEB_URL: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 'integration-test-secret-integration',
  ADMIN_API_KEY: 'integration-test-admin-key',
  GOOGLE_CLIENT_ID: 'test',
  GOOGLE_CLIENT_SECRET: 'test',
  RESEND_API_KEY: 're_test',
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: 'test-key',
  CLOUDINARY_API_SECRET: 'test-secret',
  CLOUDINARY_FOLDER: 'test',
  INNGEST_DEV: '1',
};
for (const [name, value] of Object.entries(placeholders)) process.env[name] ??= value;

afterAll(async () => {
  const { pool } = await import('../../src/db');
  await pool.end();
});
