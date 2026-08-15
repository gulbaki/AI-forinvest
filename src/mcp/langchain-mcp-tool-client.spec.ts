import { extractMcpText, extractMcpTexts } from './mcp-content.js';
import {
  LangchainMcpToolClient,
  type McpMultiServerClient,
  type McpToolHandle,
} from './langchain-mcp-tool-client.js';
import type { McpToolRequest } from './mcp-tool.port.js';

class FakeTool implements McpToolHandle {
  readonly calls: Array<{
    input: Record<string, unknown>;
    config?: { timeout?: number };
  }> = [];

  constructor(
    readonly name: string,
    private readonly handler: (
      input: Record<string, unknown>,
    ) => Promise<unknown>,
  ) {}

  invoke(
    input: Record<string, unknown>,
    config?: { timeout?: number },
  ): Promise<unknown> {
    this.calls.push({ input, config });
    return this.handler(input);
  }
}

class FakeMultiServerClient implements McpMultiServerClient {
  readonly getToolsCalls: string[][] = [];
  closeCount = 0;

  constructor(private readonly toolsByServer: Record<string, McpToolHandle[]>) {}

  getTools(...servers: string[]): Promise<McpToolHandle[]> {
    this.getToolsCalls.push(servers);
    return Promise.resolve(
      servers.flatMap((server) => this.toolsByServer[server] ?? []),
    );
  }

  close(): Promise<void> {
    this.closeCount += 1;
    return Promise.resolve();
  }
}

describe('LangchainMcpToolClient', () => {
  it('invokes the resolved tool with the timeout and wraps a string result for extractMcpText', async () => {
    const tool = new FakeTool('get_stock_info', () =>
      Promise.resolve('AAPL is up'),
    );
    const client = new LangchainMcpToolClient(
      new FakeMultiServerClient({ 'yahoo-finance': [tool] }),
      5_000,
    );
    const request: McpToolRequest = {
      server: 'yahoo-finance',
      tool: 'get_stock_info',
      arguments: { ticker: 'AAPL' },
    };

    const result = await client.callTool(request);

    expect(tool.calls).toEqual([
      { input: { ticker: 'AAPL' }, config: { timeout: 5_000 } },
    ]);
    expect(extractMcpText(result)).toBe('AAPL is up');
  });

  it('passes through content-block array results unchanged', async () => {
    const blocks = [
      { type: 'text', text: 'first' },
      { type: 'text', text: 'second' },
    ];
    const tool = new FakeTool('tavily_search', () => Promise.resolve(blocks));
    const client = new LangchainMcpToolClient(
      new FakeMultiServerClient({ 'tavily-search': [tool] }),
      5_000,
    );

    const result = await client.callTool({
      server: 'tavily-search',
      tool: 'tavily_search',
      arguments: { query: 'AAPL' },
    });

    expect(extractMcpTexts(result)).toEqual(['first', 'second']);
  });

  it('wraps a single enriched content-block object (structuredContent present) for extractMcpText', async () => {
    // @langchain/mcp-adapters returns this shape instead of a plain string
    // when the MCP result also carries `structuredContent`/`_meta` (verified
    // live against the Yahoo Finance MCP server's `get_stock_info`).
    const tool = new FakeTool('get_stock_info', () =>
      Promise.resolve({
        type: 'text',
        text: '{"symbol":"AAPL"}',
        structuredContent: { symbol: 'AAPL' },
      }),
    );
    const client = new LangchainMcpToolClient(
      new FakeMultiServerClient({ 'yahoo-finance': [tool] }),
      5_000,
    );

    const result = await client.callTool({
      server: 'yahoo-finance',
      tool: 'get_stock_info',
      arguments: { ticker: 'AAPL' },
    });

    expect(extractMcpText(result)).toBe('{"symbol":"AAPL"}');
  });

  it('loads tools for a server once and reuses them on later calls', async () => {
    const fakeClient = new FakeMultiServerClient({
      'yahoo-finance': [
        new FakeTool('get_stock_info', () => Promise.resolve('ok')),
      ],
    });
    const client = new LangchainMcpToolClient(fakeClient, 5_000);
    const request: McpToolRequest = {
      server: 'yahoo-finance',
      tool: 'get_stock_info',
      arguments: {},
    };

    await client.callTool(request);
    await client.callTool(request);

    expect(fakeClient.getToolsCalls).toEqual([['yahoo-finance']]);
  });

  it('throws a clear error for an unknown tool name', async () => {
    const client = new LangchainMcpToolClient(
      new FakeMultiServerClient({ 'yahoo-finance': [] }),
      5_000,
    );

    await expect(
      client.callTool({
        server: 'yahoo-finance',
        tool: 'missing_tool',
        arguments: {},
      }),
    ).rejects.toThrow(
      'Unknown MCP tool "missing_tool" on server "yahoo-finance"',
    );
  });

  it('maps a tool invocation failure to a thrown Error carrying the tool message', async () => {
    const tool = new FakeTool('get_stock_info', () =>
      Promise.reject(
        new Error(
          "MCP tool 'get_stock_info' on server 'yahoo-finance' returned an error: Invalid ticker",
        ),
      ),
    );
    const client = new LangchainMcpToolClient(
      new FakeMultiServerClient({ 'yahoo-finance': [tool] }),
      5_000,
    );

    await expect(
      client.callTool({
        server: 'yahoo-finance',
        tool: 'get_stock_info',
        arguments: { ticker: 'INVALID' },
      }),
    ).rejects.toThrow('Invalid ticker');
  });

  it('delegates close to the underlying client', async () => {
    const fakeClient = new FakeMultiServerClient({});
    const client = new LangchainMcpToolClient(fakeClient, 5_000);

    await client.close();

    expect(fakeClient.closeCount).toBe(1);
  });
});
