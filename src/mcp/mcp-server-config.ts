import { getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';

import type { McpServerConfigs } from './stdio-mcp-session-factory.js';

export const YAHOO_FINANCE_MCP_REVISION =
  '241e52316729474cabfb3e338a74c0e6ad4b25e0';
export const BRAVE_SEARCH_MCP_VERSION = '2.1.0';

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
        `git+https://github.com/Alex2Yang97/yahoo-finance-mcp@${YAHOO_FINANCE_MCP_REVISION}`,
        'yahoo-finance-mcp',
      ],
    },
    'brave-search': {
      command: 'npx',
      args: [
        '-y',
        `@brave/brave-search-mcp-server@${BRAVE_SEARCH_MCP_VERSION}`,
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
