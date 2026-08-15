import { Module } from '@nestjs/common';

import { AnalysisModule } from './analysis/analysis.module.js';
import { HealthModule } from './health/health.module.js';
import { UiModule } from './ui/ui.module.js';

@Module({ imports: [HealthModule, AnalysisModule, UiModule] })
export class AppModule {}
