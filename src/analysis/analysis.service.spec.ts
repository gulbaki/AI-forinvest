import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import type { FinancialAnalysisOutput } from '../orchestration/financial-analysis.workflow.js';
import { GroundedAnalysisError } from '../orchestration/grounded-analysis.error.js';
import { AnalysisService } from './analysis.service.js';

describe('AnalysisService', () => {
  it('maps the challenge request to the workflow and derives tickers', async () => {
    const workflowOutput: FinancialAnalysisOutput = {
      status: 'completed',
      answer: 'answer',
      citations: [],
      sources: [],
      warnings: [],
      decision: {
        runMarket: true,
        runRag: true,
        runNews: false,
        period: '1y',
        rationale: [],
      },
      agentResults: {},
    };
    const analyze = jest.fn().mockResolvedValue(workflowOutput);
    const service = new AnalysisService({
      get: jest.fn().mockReturnValue({ analyze }),
    });

    const result = await service.analyze({
      query: 'Optimize AAPL and MSFT',
      portfolio: [
        { ticker: 'AAPL', shares: 100 },
        { ticker: 'MSFT', shares: 50 },
      ],
      constraints: {
        maxRisk: 'medium',
        minDividendYield: 2,
        sector: 'technology',
      },
    });

    expect(analyze).toHaveBeenCalledWith({
      query: 'Optimize AAPL and MSFT',
      tickers: ['AAPL', 'MSFT'],
      portfolio: {
        holdings: [
          { ticker: 'AAPL', shares: 100 },
          { ticker: 'MSFT', shares: 50 },
        ],
        constraints: {
          maxRisk: 'medium',
          minDividendYield: 2,
          sector: 'technology',
        },
      },
    });
    expect(typeof result.requestId).toBe('string');
    expect(typeof result.durationMs).toBe('number');
    expect(result).toMatchObject(workflowOutput);
  });

  it('rejects a portfolio without constraints', async () => {
    const service = new AnalysisService({ get: jest.fn() });

    await expect(
      service.analyze({
        query: 'Optimize this portfolio',
        portfolio: [{ ticker: 'AAPL', shares: 100 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('maps an ungrounded workflow result to a service unavailable response', async () => {
    const service = new AnalysisService({
      get: jest.fn().mockReturnValue({
        analyze: jest
          .fn()
          .mockRejectedValue(new GroundedAnalysisError('No evidence')),
      }),
    });

    await expect(
      service.analyze({ query: 'What happened?' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
