import { Controller, Get, Inject } from '@nestjs/common';
import { HEALTH_REPOSITORY, HealthRepository } from './health.repository';

@Controller()
export class HealthController {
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
