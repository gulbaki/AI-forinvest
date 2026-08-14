import { Module } from '@nestjs/common';

import { RuntimeWorkflowProvider } from '../orchestration/runtime-workflow.provider.js';
import { AnalysisController } from './analysis.controller.js';
import {
  AnalysisService,
  FINANCIAL_WORKFLOW_PROVIDER,
} from './analysis.service.js';

@Module({
  controllers: [AnalysisController],
  providers: [
    AnalysisService,
    {
      provide: FINANCIAL_WORKFLOW_PROVIDER,
      useFactory: () => new RuntimeWorkflowProvider(process.env),
    },
  ],
})
export class AnalysisModule {}
