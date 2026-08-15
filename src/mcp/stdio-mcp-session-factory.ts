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
  timeoutMs: number,
) => Promise<McpSession>;

export type McpServerConfigs = Record<
  McpToolRequest['server'],
  McpServerConfig
>;

class SdkMcpSession implements McpSession {
  constructor(
    private readonly client: Client,
    private readonly timeoutMs: number,
  ) {}

  callTool(request: McpToolRequest): Promise<unknown> {
    return this.client.callTool(
      {
        name: request.tool,
        arguments: request.arguments,
      },
      undefined,
      { timeout: this.timeoutMs },
    );
  }

  close(): Promise<void> {
    return this.client.close();
  }
}

async function connectSdkSession(
  config: McpServerConfig,
  timeoutMs: number,
): Promise<McpSession> {
  const client = new Client({
    name: 'financial-intelligence-system',
    version: '0.1.0',
  });
  const transport = new StdioClientTransport(config);
  try {
    await client.connect(transport, { timeout: timeoutMs });
  } catch (error) {
    // A timed-out connect can leave a spawned server process behind.
    await client.close().catch(() => undefined);
    throw error;
  }
  return new SdkMcpSession(client, timeoutMs);
}

export class StdioMcpSessionFactory implements McpSessionFactory {
  constructor(
    private readonly configs: McpServerConfigs,
    private readonly timeoutMs = 15_000,
    private readonly connector: McpSessionConnector = connectSdkSession,
  ) {}

  connect(server: McpToolRequest['server']): Promise<McpSession> {
    return this.connector(this.configs[server], this.timeoutMs);
  }
}
