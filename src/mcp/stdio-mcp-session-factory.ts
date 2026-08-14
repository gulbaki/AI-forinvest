import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import {
  StdioClientTransport,
  type StdioServerParameters,
} from '@modelcontextprotocol/sdk/client/stdio.js';

import type {
  McpSession,
  McpSessionFactory,
} from './managed-mcp-tool-client.js';
import type { McpToolRequest } from './mcp-tool.port.js';

export type McpServerConfig = StdioServerParameters;

export type McpSessionConnector = (
  config: McpServerConfig,
) => Promise<McpSession>;

export type McpServerConfigs = Record<
  McpToolRequest['server'],
  McpServerConfig
>;


class SdkMcpSession implements McpSession {
  constructor(private readonly client: Client) {}

  callTool(request: McpToolRequest): Promise<unknown> {
    return this.client.callTool({
      name: request.tool,
      arguments: request.arguments,
    });
  }

  close(): Promise<void> {
    return this.client.close();
  }
}

async function connectSdkSession(config: McpServerConfig): Promise<McpSession> {
  const client = new Client({
    name: 'financial-intelligence-system',
    version: '0.1.0',
  });
  const transport = new StdioClientTransport(config);
  await client.connect(transport);
  return new SdkMcpSession(client);
}

export class StdioMcpSessionFactory implements McpSessionFactory {
  constructor(
    private readonly configs: McpServerConfigs,
    private readonly connector: McpSessionConnector = connectSdkSession,
  ) {}

  connect(server: McpToolRequest['server']): Promise<McpSession> {
    return this.connector(this.configs[server]);
  }
}
