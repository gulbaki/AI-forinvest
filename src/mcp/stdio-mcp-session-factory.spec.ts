import type { McpSession } from './managed-mcp-tool-client.js';
import {
  StdioMcpSessionFactory,
  type McpServerConfig,
} from './stdio-mcp-session-factory.js';

const session: McpSession = {
  callTool: () => Promise.resolve({ ok: true }),
  close: () => Promise.resolve(),
};

describe('StdioMcpSessionFactory', () => {
  it('connects with the configuration belonging to the requested server', async () => {
    const yahooConfig: McpServerConfig = {
      command: 'uvx',
      args: ['yahoo-finance-mcp'],
    };
    const tavilyConfig: McpServerConfig = {
      command: 'node',
      args: ['tavily-mcp'],
    };
    const receivedConfigs: McpServerConfig[] = [];
    const receivedTimeouts: number[] = [];
    const factory = new StdioMcpSessionFactory(
      {
        'yahoo-finance': yahooConfig,
        'tavily-search': tavilyConfig,
      },
      7_500,
      (config, timeoutMs) => {
        receivedConfigs.push(config);
        receivedTimeouts.push(timeoutMs);
        return Promise.resolve(session);
      },
    );

    const result = await factory.connect('yahoo-finance');

    expect(result).toBe(session);
    expect(receivedConfigs).toEqual([yahooConfig]);
    expect(receivedTimeouts).toEqual([7_500]);
  });
});
