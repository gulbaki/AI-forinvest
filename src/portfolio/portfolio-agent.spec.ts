import type { AgentResult } from '../analysis/agent-result.js';
import { PortfolioAgent } from './portfolio-agent.js';
import { PortfolioOptimizer } from './portfolio-optimizer.js';

describe('PortfolioAgent', () => {
  it('uses Yahoo dividend yields as percentage points', () => {
    const marketResult: AgentResult = {
      summary: JSON.stringify({
        period: '1y',
        tickers: [
          {
            ticker: 'MSFT',
            observations: 252,
            endClose: 500,
            totalReturnPercent: 8,
            currentPrice: 500,
            dividendYield: 0.8,
            sector: 'technology',
            beta: 0.9,
          },
        ],
      }),
      sources: [],
      warnings: [],
    };
    const agent = new PortfolioAgent(new PortfolioOptimizer());

    const output = agent.run({
      holdings: [{ ticker: 'MSFT', shares: 50 }],
      constraints: {
        maxRisk: 'medium',
        minDividendYield: 2,
        sector: 'technology',
      },
      marketResult,
    });

    expect(output.recommendation.status).toBe('infeasible');
    expect(output.recommendation.candidate.dividendYieldPercent).toBe(0.8);
    expect(output.result.warnings).toContain(
      'No allocation satisfies every portfolio constraint; returning the nearest candidate.',
    );
    expect(output.result.sources).toEqual([
      expect.objectContaining({
        id: 'portfolio',
        kind: 'market',
        title: 'Deterministic portfolio optimization',
      }),
    ]);
  });
});
