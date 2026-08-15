import { PortfolioOptimizer } from './portfolio-optimizer.js';

describe('PortfolioOptimizer', () => {
  const optimizer = new PortfolioOptimizer();

  it('returns a feasible allocation whose weights total 100 percent', () => {
    const result = optimizer.optimize({
      holdings: [
        { ticker: 'AAA', shares: 10 },
        { ticker: 'BBB', shares: 10 },
      ],
      assets: [
        {
          ticker: 'AAA',
          price: 100,
          dividendYieldPercent: 3,
          beta: 0.8,
          expectedReturnPercent: 8,
          sector: 'technology',
        },
        {
          ticker: 'BBB',
          price: 100,
          dividendYieldPercent: 2.5,
          beta: 1,
          expectedReturnPercent: 10,
          sector: 'technology',
        },
      ],
      constraints: {
        maxRisk: 'medium',
        minDividendYield: 2,
        sector: 'technology',
      },
    });

    expect(result.status).toBe('feasible');
    expect(
      Object.values(result.candidate.weights).reduce(
        (total, weight) => total + weight,
        0,
      ),
    ).toBe(100);
    expect(result.violations).toEqual([]);
  });

  it('returns violations and the nearest candidate for the challenge portfolio', () => {
    const result = optimizer.optimize({
      holdings: [
        { ticker: 'AAPL', shares: 100 },
        { ticker: 'MSFT', shares: 50 },
        { ticker: 'GOOGL', shares: 25 },
      ],
      assets: [
        {
          ticker: 'AAPL',
          price: 220,
          dividendYieldPercent: 0.45,
          beta: 1.1,
          expectedReturnPercent: 9,
          sector: 'technology',
        },
        {
          ticker: 'MSFT',
          price: 500,
          dividendYieldPercent: 0.8,
          beta: 0.9,
          expectedReturnPercent: 8,
          sector: 'technology',
        },
        {
          ticker: 'GOOGL',
          price: 200,
          dividendYieldPercent: 0.4,
          beta: 1,
          expectedReturnPercent: 10,
          sector: 'technology',
        },
      ],
      constraints: {
        maxRisk: 'medium',
        minDividendYield: 2,
        sector: 'technology',
      },
    });

    expect(result.status).toBe('infeasible');
    expect(result.candidate.weights).toEqual({
      AAPL: 0,
      MSFT: 100,
      GOOGL: 0,
    });
    expect(result.violations).toEqual([
      {
        constraint: 'minDividendYield',
        required: 2,
        actual: 0.8,
        shortfall: 1.2,
      },
    ]);
  });

  it('exhausts the six-asset grid and picks the highest-return allocation', () => {
    const holdings = Array.from({ length: 6 }, (_, index) => ({
      ticker: `T${index}`,
      shares: 1,
    }));
    const assets = holdings.map((holding, index) => ({
      ticker: holding.ticker,
      price: 100,
      dividendYieldPercent: 2,
      beta: 0.8,
      expectedReturnPercent: index,
      sector: 'technology',
    }));

    const result = optimizer.optimize({
      holdings,
      assets,
      constraints: {
        maxRisk: 'medium',
        minDividendYield: 0,
        sector: 'technology',
      },
    });

    expect(result.status).toBe('feasible');
    expect(result.candidate.weights['T5']).toBe(100);
    expect(result.candidate.expectedReturnPercent).toBe(5);
  });
});
