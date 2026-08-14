import { getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';

import type { McpServerConfigs } from './stdio-mcp-session-factory.js';

export interface McpServerConfigInput {
  braveApiKey: string;
}

export function createMcpServerConfigs(
  input: McpServerConfigInput,
): McpServerConfigs {
  return {
    'yahoo-finance': {
      command: 'uvx',
      args: [
        '--from',
        'git+https://github.com/Alex2Yang97/yahoo-finance-mcp',
        'yahoo-finance-mcp',
      ],
    },
    'brave-search': {
      command: 'npx',
      args: [
        '-y',
        '@brave/brave-search-mcp-server',
        '--transport',
        'stdio',
      ],
      env: {
        ...getDefaultEnvironment(),
        BRAVE_API_KEY: input.braveApiKey,
      },
    },
  };
}
