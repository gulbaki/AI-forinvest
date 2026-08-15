import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

import type { McpToolRequest } from './mcp-tool.port.js';
import {
  isTransientMcpError,
  ManagedMcpToolClient,
  McpToolExecutionError,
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

describe('isTransientMcpError', () => {
  it('treats SDK timeouts and closed connections as transient', () => {
    expect(
      isTransientMcpError(new McpError(ErrorCode.RequestTimeout, 'timed out')),
    ).toBe(true);
    expect(
      isTransientMcpError(new McpError(ErrorCode.ConnectionClosed, 'closed')),
    ).toBe(true);
    expect(
      isTransientMcpError(new McpError(ErrorCode.InvalidRequest, 'invalid')),
    ).toBe(false);
    expect(isTransientMcpError(new McpToolExecutionError('bad ticker'))).toBe(
      false,
    );
  });
});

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

  it('rejects MCP tool error results and evicts the session', async () => {
    const close = jest.fn().mockResolvedValue(undefined);
    const connect = jest.fn();
    const session: McpSession = {
      callTool: jest.fn().mockResolvedValue({
        isError: true,
        content: [{ type: 'text', text: 'Invalid ticker' }],
      }),
      close,
    };
    const factory: McpSessionFactory = {
      connect: connect.mockResolvedValue(session),
    };
    const client = new ManagedMcpToolClient(factory, isTransientMcpError);

    await expect(
      client.callTool({
        server: 'yahoo-finance',
        tool: 'get_stock_info',
        arguments: { ticker: 'INVALID' },
      }),
    ).rejects.toBeInstanceOf(McpToolExecutionError);
    expect(close).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('evicts the session when the SDK reports a request timeout', async () => {
    const close = jest.fn().mockResolvedValue(undefined);
    const session: McpSession = {
      callTool: jest
        .fn()
        .mockRejectedValue(new McpError(ErrorCode.RequestTimeout, 'timed out')),
      close,
    };
    const client = new ManagedMcpToolClient(
      { connect: jest.fn().mockResolvedValue(session) },
      () => false,
    );

    await expect(
      client.callTool({
        server: 'tavily-search',
        tool: 'tavily_search',
        arguments: { query: 'AAPL' },
      }),
    ).rejects.toBeInstanceOf(McpError);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('reconnects once after a transient transport error', async () => {
    const brokenClose = jest.fn().mockResolvedValue(undefined);
    const broken: McpSession = {
      callTool: jest
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('reset'), { code: 'ECONNRESET' }),
        ),
      close: brokenClose,
    };
    const healthy: McpSession = {
      callTool: jest.fn().mockResolvedValue({ ok: true }),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const connect = jest
      .fn()
      .mockResolvedValueOnce(broken)
      .mockResolvedValueOnce(healthy);
    const client = new ManagedMcpToolClient({ connect }, isTransientMcpError);

    await expect(
      client.callTool({
        server: 'yahoo-finance',
        tool: 'get_stock_info',
        arguments: { ticker: 'AAPL' },
      }),
    ).resolves.toEqual({ ok: true });
    expect(connect).toHaveBeenCalledTimes(2);
    expect(brokenClose).toHaveBeenCalledTimes(1);
  });

  it('shares one in-flight connection between concurrent first calls', async () => {
    const session = new FakeSession();
    let resolveConnection: ((value: McpSession) => void) | undefined;
    const connect = jest.fn(
      () =>
        new Promise<McpSession>((resolve) => {
          resolveConnection = resolve;
        }),
    );
    const client = new ManagedMcpToolClient({ connect }, () => false);
    const request: McpToolRequest = {
      server: 'yahoo-finance',
      tool: 'get_stock_info',
      arguments: { ticker: 'AAPL' },
    };

    const first = client.callTool(request);
    const second = client.callTool(request);
    expect(connect).toHaveBeenCalledTimes(1);
    resolveConnection?.(session);

    await expect(Promise.all([first, second])).resolves.toEqual([
      { ok: true },
      { ok: true },
    ]);
    await client.close();
    expect(session.closeCount).toBe(1);
  });

  it('does not let a hanging close hide the original failure', async () => {
    const session: McpSession = {
      callTool: jest
        .fn()
        .mockRejectedValue(new McpError(ErrorCode.RequestTimeout, 'timed out')),
      close: jest.fn(() => new Promise(() => undefined)),
    };
    const client = new ManagedMcpToolClient(
      { connect: jest.fn().mockResolvedValue(session) },
      () => false,
    );

    await expect(
      client.callTool({
        server: 'tavily-search',
        tool: 'tavily_search',
        arguments: { query: 'AAPL' },
      }),
    ).rejects.toBeInstanceOf(McpError);
  });

  it('closes an in-flight connection that finishes after client shutdown', async () => {
    const close = jest.fn().mockResolvedValue(undefined);
    const session: McpSession = {
      callTool: jest.fn(),
      close,
    };
    let resolveConnection: ((value: McpSession) => void) | undefined;
    const client = new ManagedMcpToolClient(
      {
        connect: jest.fn(
          () =>
            new Promise<McpSession>((resolve) => {
              resolveConnection = resolve;
            }),
        ),
      },
      () => false,
    );
    const toolCall = client.callTool({
      server: 'yahoo-finance',
      tool: 'get_stock_info',
      arguments: { ticker: 'AAPL' },
    });

    await client.close();
    resolveConnection?.(session);

    await expect(toolCall).rejects.toThrow('MCP client is closed');
    expect(close).toHaveBeenCalledTimes(1);
  });
});
