import { z } from 'zod';

import type { AgentResult } from '../analysis/agent-result.js';
import type {
  PortfolioConstraints,
  PortfolioHolding,
  PortfolioOptimizationResult,
  PortfolioOptimizer,
} from './portfolio-optimizer.js';

const MarketSummarySchema = z.object({
  tickers: z.array(
    z.object({
      ticker: z.string(),
      endClose: z.number().positive().optional(),
      totalReturnPercent: z.number().optional(),
      currentPrice: z.number().positive().optional(),
      dividendYield: z.number().nonnegative().optional(),
      sector: z.string().min(1).optional(),
      beta: z.number().nonnegative().optional(),
    }),
  ),
});

export interface PortfolioAgentInput {
  holdings: PortfolioHolding[];
  constraints: PortfolioConstraints;
  marketResult: AgentResult;
}

export interface PortfolioAgentOutput {
  result: AgentResult;
  recommendation: PortfolioOptimizationResult;
}

export class PortfolioAgent {
  constructor(private readonly optimizer: PortfolioOptimizer) {}

  run(input: PortfolioAgentInput): PortfolioAgentOutput {
    const parsedSummary = MarketSummarySchema.parse(
      JSON.parse(input.marketResult.summary) as unknown,
    );
    const metricsByTicker = new Map(
      parsedSummary.tickers.map((metrics) => [metrics.ticker, metrics]),
    );
    const assets = input.holdings.map((holding) => {
      const metrics = metricsByTicker.get(holding.ticker);
      const price = metrics?.currentPrice ?? metrics?.endClose;

      if (
        metrics === undefined ||
        price === undefined ||
        metrics.dividendYield === undefined ||
        metrics.beta === undefined ||
        metrics.totalReturnPercent === undefined ||
        metrics.sector === undefined
      ) {
        throw new Error(`Incomplete market metrics for ${holding.ticker}`);
      }

      return {
        ticker: holding.ticker,
        price,
        dividendYieldPercent: metrics.dividendYield,
        beta: metrics.beta,
        expectedReturnPercent: metrics.totalReturnPercent,
        sector: metrics.sector,
      };
    });
    const recommendation = this.optimizer.optimize({
      holdings: input.holdings,
      assets,
      constraints: input.constraints,
    });
    const warnings =
      recommendation.status === 'infeasible'
        ? [
            'No allocation satisfies every portfolio constraint; returning the nearest candidate.',
          ]
        : [];
    const summary = JSON.stringify(recommendation);

    return {
      recommendation,
      result: {
        summary,
        sources: [
          {
            id: 'portfolio',
            kind: 'market',
            title: 'Deterministic portfolio optimization',
            excerpt: summary,
          },
        ],
        warnings,
      },
    };
  }
}
