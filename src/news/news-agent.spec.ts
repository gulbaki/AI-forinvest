import { NewsAgent } from './news-agent.js';
import type { McpToolPort } from '../mcp/mcp-tool.port.js';

describe('NewsAgent', () => {
  it('uses Brave news search and preserves URL citations', async () => {
    const callTool = jest.fn().mockResolvedValue({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            title: 'Apple launches new product',
            url: 'https://example.com/apple-news',
            description: 'The launch may affect future revenue.',
          }),
        },
        {
          type: 'text',
          text: JSON.stringify({
            title: 'Analysts discuss Apple demand',
            url: 'https://example.com/apple-demand',
            description: 'Demand expectations changed.',
          }),
        },
      ],
    });
    const mcp: McpToolPort = { callTool, close: jest.fn() };
    const agent = new NewsAgent(mcp);

    const result = await agent.run({
      query: 'What is the latest news?',
      tickers: ['AAPL'],
    });

    expect(callTool).toHaveBeenCalledWith({
      server: 'brave-search',
      tool: 'brave_news_search',
      arguments: {
        query: 'AAPL What is the latest news?',
        count: 10,
        freshness: 'pw',
      },
    });
    expect(result.sources).toEqual([
      {
        id: 'news-1',
        kind: 'news',
        title: 'Apple launches new product',
        url: 'https://example.com/apple-news',
        excerpt: 'The launch may affect future revenue.',
      },
      {
        id: 'news-2',
        kind: 'news',
        title: 'Analysts discuss Apple demand',
        url: 'https://example.com/apple-demand',
        excerpt: 'Demand expectations changed.',
      },
    ]);
  });
});
