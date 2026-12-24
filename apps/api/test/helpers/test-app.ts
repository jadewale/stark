import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../../src/app';

/** Boots the real app against stark_test, without listening on a port. Close it in afterAll. */
export async function createTestApp(): Promise<{ app: INestApplication; http: ReturnType<typeof request> }> {
  const app = await createApp({ logger: false });
  await app.init();
  return { app, http: request(app.getHttpServer()) };
}
