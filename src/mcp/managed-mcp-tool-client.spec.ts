import type { McpToolRequest } from './mcp-tool.port.js';
import {
  ManagedMcpToolClient,
  type McpSession,
  type McpSessionFactory,
} from './managed-mcp-tool-client.js';

class FakeSession implements McpSession {
  readonly requests: McpToolRequest[] = [];
  closeCount = 0;

  callTool(request: McpToolRequest): Promise<{ ok: true }> {
    this.requests.push(request);
    return Promise.resolve({ ok: true });
  }

  close(): Promise<void> {
    this.closeCount += 1;
    return Promise.resolve();
  }
}

class FakeSessionFactory implements McpSessionFactory {
  connectCount = 0;

  constructor(readonly session: FakeSession) {}

  connect(): Promise<McpSession> {
    this.connectCount += 1;
    return Promise.resolve(this.session);
  }
}

describe('ManagedMcpToolClient', () => {
  it('reuses a server session and closes it during shutdown', async () => {
    const session = new FakeSession();
    const factory = new FakeSessionFactory(session);
    const client = new ManagedMcpToolClient(factory, () => false);
    const request: McpToolRequest = {
      server: 'yahoo-finance',
      tool: 'get_stock_info',
      arguments: { ticker: 'AAPL' },
    };

    await client.callTool(request);
    await client.callTool(request);
    await client.close();

    expect(factory.connectCount).toBe(1);
    expect(session.requests).toEqual([request, request]);
    expect(session.closeCount).toBe(1);
  });
});
