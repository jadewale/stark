import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { toNodeHandler } from 'better-auth/node';
import express from 'express';
import { serve } from 'inngest/express';
import { AdminModule } from './admin/admin.module';
import { auth } from './auth/auth';
import { ADMIN_KEY_HEADER, AdminKeyGuard, SessionGuard } from './auth/guards';
import { config } from './config';
import { GamesModule } from './games/games.module';
import { HealthController } from './health/health.controller';
import { DrizzleHealthRepository, HEALTH_REPOSITORY } from './health/health.repository';
import { inngest } from './inngest/client';
import { functions } from './inngest/functions';
import { McpModule } from './mcp/mcp.module';
import { MetaController } from './meta/meta.controller';
import { NotificationsModule } from './notifications/notifications.module';
import { PlayersModule } from './players/players.module';
import { useFormSchemas } from './swagger-forms';
import { VALIDATION_OPTIONS } from './validation';
import { RealtimeModule } from './realtime/realtime.module';
import { ResultsModule } from './results/results.module';
import { TeamOfTheWeekModule } from './team-of-the-week/team-of-the-week.module';

@Module({
  imports: [AdminModule, GamesModule, McpModule, NotificationsModule, PlayersModule, RealtimeModule, ResultsModule, TeamOfTheWeekModule],
  controllers: [HealthController, MetaController],
  providers: [SessionGuard, AdminKeyGuard, { provide: HEALTH_REPOSITORY, useClass: DrizzleHealthRepository }],
})
export class AppModule {}

/** The configured app, not yet listening. main.ts listens on it; e2e tests drive it with supertest. */
export async function createApp(options: { logger?: false } = {}): Promise<INestApplication> {
  // Body parsing is off so Better Auth can read raw requests; JSON is parsed below for everything else.
  const app = await NestFactory.create(AppModule, { bodyParser: false, ...options });
  const http = app.getHttpAdapter().getInstance() as express.Express;

  http.all('/api/auth/*splat', toNodeHandler(auth));
  // Inngest step payloads can be large.
  http.use('/api/inngest', express.json({ limit: '10mb' }), serve({ client: inngest, functions }));
  http.use(express.json());
  // Swagger's admin forms post application/x-www-form-urlencoded.
  http.use(express.urlencoded({ extended: true }));

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe(VALIDATION_OPTIONS));
  app.enableCors({ origin: config.webUrl, credentials: true });

  const doc = new DocumentBuilder()
    .setTitle('Stark API')
    .setDescription('Admin endpoints need the admin key: click Authorize and paste it into x-admin-key.')
    .addApiKey({ type: 'apiKey', in: 'header', name: ADMIN_KEY_HEADER }, 'admin-key')
    .addCookieAuth('better-auth.session_token', { type: 'apiKey', in: 'cookie' }, 'session')
    .build();
  SwaggerModule.setup('api/docs', app, () => useFormSchemas(SwaggerModule.createDocument(app, doc)));
  return app;
}
