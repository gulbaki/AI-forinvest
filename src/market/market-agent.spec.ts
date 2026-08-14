import { MarketAgent } from './market-agent.js';
import type { McpToolPort } from '../mcp/mcp-tool.port.js';

describe('MarketAgent', () => {
  it('calls Yahoo history with period 5y and returns compact metrics', async () => {
    const callTool = jest
      .fn()
      .mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify([
              { Date: '2021-01-01', Close: 100 },
              { Date: '2026-01-01', Close: 125 },
            ]),
          },
        ],
      })
      .mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              currentPrice: 125,
              dividendYield: 0.004,
              sector: 'Technology',
              beta: 1.2,
            }),
          },
        ],
      });
    const mcp: McpToolPort = { callTool, close: jest.fn() };
    const agent = new MarketAgent(mcp);

    const result = await agent.run({ tickers: ['AAPL'], period: '5y' });

    expect(callTool).toHaveBeenNthCalledWith(1, {
      server: 'yahoo-finance',
      tool: 'get_historical_stock_prices',
      arguments: { ticker: 'AAPL', period: '5y', interval: '1d' },
    });
    expect(callTool).toHaveBeenNthCalledWith(2, {
      server: 'yahoo-finance',
      tool: 'get_stock_info',
      arguments: { ticker: 'AAPL' },
    });
    expect(JSON.parse(result.summary)).toEqual({
      period: '5y',
      tickers: [
        {
          ticker: 'AAPL',
          observations: 2,
          startClose: 100,
          endClose: 125,
          totalReturnPercent: 25,
          currentPrice: 125,
          dividendYield: 0.004,
          sector: 'Technology',
          beta: 1.2,
        },
      ],
    });
    expect(result.sources).toEqual([
      {
        id: 'yahoo-AAPL-5y',
        kind: 'market',
        title: 'Yahoo Finance market data for AAPL (5y)',
      },
    ]);
  });
});
