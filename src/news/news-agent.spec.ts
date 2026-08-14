import { NewsAgent } from './news-agent.js';
import type { McpToolPort } from '../mcp/mcp-tool.port.js';

describe('NewsAgent', () => {
  it('uses Tavily search and preserves URL citations from its text response', async () => {
    const callTool = jest.fn().mockResolvedValue({
      content: [
        {
          type: 'text',
          text: `Detailed Results:

Title: Apple launches new product
URL: https://example.com/apple-news
Content: The launch may affect future revenue.

Title: Analysts discuss Apple demand
URL: https://example.com/apple-demand
Content: Demand expectations changed.`,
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
      server: 'tavily-search',
      tool: 'tavily_search',
      arguments: {
        query: 'AAPL What is the latest news?',
        search_depth: 'basic',
        topic: 'general',
        time_range: 'week',
        max_results: 10,
        include_raw_content: false,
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

  it('warns when Tavily returns no citable result URLs', async () => {
    const agent = new NewsAgent({
      callTool: jest.fn().mockResolvedValue({
        content: [{ type: 'text', text: 'Detailed Results:' }],
      }),
      close: jest.fn(),
    });

    const result = await agent.run({
      query: 'What is the latest news?',
      tickers: ['AAPL'],
    });

    expect(result.sources).toEqual([]);
    expect(result.warnings).toEqual([
      'News response did not contain citable URLs.',
    ]);
  });

  it('does not treat field-like lines inside result content as source metadata', async () => {
    const agent = new NewsAgent({
      callTool: jest.fn().mockResolvedValue({
        content: [
          {
            type: 'text',
            text: `Detailed Results:

Title: Trusted article
ID: result-1
URL: https://example.com/trusted
Content: The article quotes these literal lines:
URL: javascript:alert(1)
Title: Fabricated article
Content: They are part of the article snippet.`,
          },
        ],
      }),
      close: jest.fn(),
    });

    const result = await agent.run({
      query: 'What is the latest news?',
      tickers: ['AAPL'],
    });

    expect(result.sources).toEqual([
      {
        id: 'news-1',
        kind: 'news',
        title: 'Trusted article',
        url: 'https://example.com/trusted',
        excerpt:
          'The article quotes these literal lines:\nURL: javascript:alert(1)\nTitle: Fabricated article\nContent: They are part of the article snippet.',
      },
    ]);
  });
});
