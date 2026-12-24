import 'reflect-metadata';
import { config } from './config';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  app.enableShutdownHooks();
  await app.listen(config.port, '0.0.0.0');
  console.log(`api listening on ${config.port}`);
}
bootstrap();
