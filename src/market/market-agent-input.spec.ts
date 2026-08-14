import { MarketAgentInputSchema } from './market-agent-input.js';

describe('MarketAgentInputSchema', () => {
  it('accepts a five-year period for historical performance analysis', () => {
    const input = MarketAgentInputSchema.parse({
      tickers: ['AAPL'],
      period: '5y',
    });

    expect(input).toEqual({ tickers: ['AAPL'], period: '5y' });
  });

  it('rejects an unsupported market period', () => {
    expect(() =>
      MarketAgentInputSchema.parse({ tickers: ['AAPL'], period: '2y' }),
    ).toThrow();
  });
});
