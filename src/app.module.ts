import { Module } from '@nestjs/common';

import { AnalysisModule } from './analysis/analysis.module.js';
import { HealthModule } from './health/health.module.js';

@Module({ imports: [HealthModule, AnalysisModule] })
export class AppModule {}
