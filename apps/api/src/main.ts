import 'reflect-metadata';
import { config } from './config';
import { Controller, Get, Inject, Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { toNodeHandler } from 'better-auth/node';
import express from 'express';
import { serve } from 'inngest/express';
import { AdminModule } from './admin/admin.module';
import { auth } from './auth/auth';
import { ADMIN_KEY_HEADER, AdminKeyGuard, SessionGuard } from './auth/guards';
import { DrizzleHealthRepository, HEALTH_REPOSITORY, HealthRepository } from './health/health.repository';
import { inngest } from './inngest/client';
import { functions } from './inngest/functions';

@Controller()
class HealthController {
  constructor(@Inject(HEALTH_REPOSITORY) private readonly healthRepo: HealthRepository) {}

  @Get('health')
  health() {
    return { ok: true, machine: process.env.FLY_MACHINE_ID ?? 'local', region: process.env.FLY_REGION ?? 'local' };
  }

  // Separate from /health so a database blip doesn't make Fly restart the machine.
  @Get('health/db')
  async dbHealth() {
    const started = Date.now();
    await this.healthRepo.ping();
    return { ok: true, ms: Date.now() - started };
  }
}

@Module({
  imports: [AdminModule],
  controllers: [HealthController],
  providers: [SessionGuard, AdminKeyGuard, { provide: HEALTH_REPOSITORY, useClass: DrizzleHealthRepository }],
})
class AppModule {}

async function bootstrap() {
  // Body parsing is off so Better Auth can read raw requests; JSON is parsed below for everything else.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const http = app.getHttpAdapter().getInstance() as express.Express;

  http.all('/api/auth/*splat', toNodeHandler(auth));
  // Inngest step payloads can be large.
  http.use('/api/inngest', express.json({ limit: '10mb' }), serve({ client: inngest, functions }));
  http.use(express.json());

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableCors({ origin: config.webUrl, credentials: true });

  const doc = new DocumentBuilder()
    .setTitle('Stark API')
    .setDescription('Admin endpoints need the admin key: click Authorize and paste it into x-admin-key.')
    .addApiKey({ type: 'apiKey', in: 'header', name: ADMIN_KEY_HEADER }, 'admin-key')
    .addCookieAuth('better-auth.session_token', { type: 'apiKey', in: 'cookie' }, 'session')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, doc));

  app.enableShutdownHooks();
  await app.listen(config.port, '0.0.0.0');
  console.log(`api listening on ${config.port}`);
}
bootstrap();
