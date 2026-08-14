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
    const braveConfig: McpServerConfig = {
      command: 'npx',
      args: ['brave-search-mcp'],
    };
    const receivedConfigs: McpServerConfig[] = [];
    const factory = new StdioMcpSessionFactory(
      {
        'yahoo-finance': yahooConfig,
        'brave-search': braveConfig,
      },
      (config) => {
        receivedConfigs.push(config);
        return Promise.resolve(session);
      },
    );

    const result = await factory.connect('yahoo-finance');

    expect(result).toBe(session);
    expect(receivedConfigs).toEqual([yahooConfig]);
  });
});
