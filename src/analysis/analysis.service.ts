import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import type {
  FinancialAnalysisInput,
  FinancialAnalysisOutput,
  FinancialAnalysisWorkflow,
} from '../orchestration/financial-analysis.workflow.js';
import { GroundedAnalysisError } from '../orchestration/grounded-analysis.error.js';
import type {
  PortfolioConstraints,
  PortfolioHolding,
} from '../portfolio/portfolio-optimizer.js';

export const FINANCIAL_WORKFLOW_PROVIDER = Symbol(
  'FINANCIAL_WORKFLOW_PROVIDER',
);

export interface AnalyzeRequest {
  query: string;
  portfolio?: PortfolioHolding[];
  constraints?: PortfolioConstraints;
}

export interface AnalyzeResponse extends FinancialAnalysisOutput {
  requestId: string;
  durationMs: number;
}

export interface FinancialWorkflowProvider {
  get(): Pick<FinancialAnalysisWorkflow, 'analyze'>;
}

function extractTickers(request: AnalyzeRequest): string[] {
  const tickers = new Set(request.portfolio?.map((item) => item.ticker) ?? []);
  const queryTickers = request.query.match(/\b[A-Z][A-Z0-9.-]{0,9}\b/g) ?? [];

  for (const ticker of queryTickers) {
    tickers.add(ticker);
  }

  return [...tickers];
}

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    @Inject(FINANCIAL_WORKFLOW_PROVIDER)
    private readonly workflowProvider: FinancialWorkflowProvider,
  ) {}

  async analyze(request: AnalyzeRequest): Promise<AnalyzeResponse> {
    if (
      (request.portfolio === undefined) !==
      (request.constraints === undefined)
    ) {
      throw new BadRequestException(
        'portfolio and constraints must be provided together',
      );
    }

    const requestId = randomUUID();
    const startedAt = performance.now();
    const workflowInput: FinancialAnalysisInput = {
      query: request.query,
      tickers: extractTickers(request),
      portfolio:
        request.portfolio === undefined || request.constraints === undefined
          ? undefined
          : {
              holdings: request.portfolio,
              constraints: request.constraints,
            },
    };
    try {
      const output = await this.workflowProvider.get().analyze(workflowInput);
      const durationMs = Number((performance.now() - startedAt).toFixed(2));

      this.logger.log({
        event: 'financial_analysis_completed',
        requestId,
        status: output.status,
        durationMs,
        agents: Object.keys(output.agentResults),
        warningCount: output.warnings.length,
      });

      return { requestId, durationMs, ...output };
    } catch (error) {
      this.logger.error({
        event: 'financial_analysis_failed',
        requestId,
        durationMs: Number((performance.now() - startedAt).toFixed(2)),
        errorType: error instanceof Error ? error.name : typeof error,
      });
      if (error instanceof GroundedAnalysisError) {
        throw new ServiceUnavailableException(
          'No grounded answer could be produced from the available evidence.',
        );
      }
      throw error;
    }
  }
}
