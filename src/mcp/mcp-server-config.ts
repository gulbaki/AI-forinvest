import { resolve } from 'node:path';

import type { StdioConnection } from '@langchain/mcp-adapters';
import { getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';

import type { McpToolRequest } from './mcp-tool.port.js';

export const YAHOO_FINANCE_MCP_REVISION =
  '241e52316729474cabfb3e338a74c0e6ad4b25e0';

export interface McpServerConfigInput {
  tavilyApiKey: string;
}

export type McpServerConfigs = Record<McpToolRequest['server'], StdioConnection>;

export function createMcpServerConfigs(
  input: McpServerConfigInput,
): McpServerConfigs {
  return {
    'yahoo-finance': {
      command: 'uvx',
      args: [
        // The pinned revision does not constrain its `mcp` dependency, and
        // mcp 2.0.0 removed the `mcp.server.fastmcp` module the server imports.
        '--with',
        'mcp<2',
        '--from',
        `git+https://github.com/Alex2Yang97/yahoo-finance-mcp@${YAHOO_FINANCE_MCP_REVISION}`,
        'yahoo-finance-mcp',
      ],
    },
    'tavily-search': {
      command: 'node',
      args: [resolve('node_modules/tavily-mcp/build/index.js')],
      env: {
        ...getDefaultEnvironment(),
        TAVILY_API_KEY: input.tavilyApiKey,
      },
    },
  };
}
