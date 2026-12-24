import { Module } from '@nestjs/common';
import { AdminKeyGuard, SessionGuard } from '../auth/guards';
import { AdminResultsController, ResultsController } from './results.controller';
import { DrizzleResultsRepository, RESULTS_REPOSITORY } from './results.repository';
import { ResultsService } from './results.service';

@Module({
  controllers: [AdminResultsController, ResultsController],
  providers: [ResultsService, AdminKeyGuard, SessionGuard, { provide: RESULTS_REPOSITORY, useClass: DrizzleResultsRepository }],
})
export class ResultsModule {}
