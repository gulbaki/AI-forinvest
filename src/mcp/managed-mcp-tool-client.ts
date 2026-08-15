import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

import { runWithRetry } from '../common/resilience/retry.js';
import { extractMcpText } from './mcp-content.js';
import type { McpToolPort, McpToolRequest } from './mcp-tool.port.js';

export interface McpSession {
  callTool(request: McpToolRequest): Promise<unknown>;
  close(): Promise<void>;
}

export interface McpSessionFactory {
  connect(server: McpToolRequest['server']): Promise<McpSession>;
}

export class McpToolExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'McpToolExecutionError';
  }
}

const TRANSIENT_MCP_ERROR_CODES: ReadonlySet<number> = new Set([
  ErrorCode.RequestTimeout,
  ErrorCode.ConnectionClosed,
]);

export function isTransientMcpError(error: unknown): boolean {
  if (error instanceof McpError) {
    return TRANSIENT_MCP_ERROR_CODES.has(error.code);
  }
  if (error instanceof McpToolExecutionError) {
    return false;
  }
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }

  const code = (error as { code?: unknown }).code;
  return (
    typeof code === 'string' &&
    ['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT'].includes(code)
  );
}

function assertSuccessfulResult(result: unknown): void {
  if (
    typeof result === 'object' &&
    result !== null &&
    'isError' in result &&
    (result as { isError?: unknown }).isError === true
  ) {
    throw new McpToolExecutionError(
      extractMcpText(result) ?? 'MCP tool returned an error result',
    );
  }
}

export class ManagedMcpToolClient implements McpToolPort {
  private readonly sessions = new Map<McpToolRequest['server'], McpSession>();
  private readonly connectingSessions = new Map<
    McpToolRequest['server'],
    Promise<McpSession>
  >();
  private closed = false;

  constructor(
    private readonly sessionFactory: McpSessionFactory,
    private readonly shouldRetry: (error: unknown) => boolean,
  ) { }

  async callTool(request: McpToolRequest): Promise<unknown> {
    if (this.closed) {
      throw new Error('MCP client is closed');
    }

    return runWithRetry(
      async () => {
        const session = await this.getSession(request.server);
        try {
          const result = await session.callTool(request);
          assertSuccessfulResult(result);
          return result;
        } catch (error) {
          this.evictSession(request.server, session);
          throw error;
        }
      },
      {
        maxAttempts: 2,
        shouldRetry: this.shouldRetry,
      },
    );
  }

  async close(): Promise<void> {
    this.closed = true;
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(sessions.map(async (session) => this.safeClose(session)));
  }

  private async getSession(
    server: McpToolRequest['server'],
  ): Promise<McpSession> {
    const existing = this.sessions.get(server);
    if (existing) {
      return existing;
    }

    const connecting = this.connectingSessions.get(server);
    if (connecting) {
      return connecting;
    }

    const connection = this.connectSession(server);
    this.connectingSessions.set(server, connection);
    try {
      return await connection;
    } finally {
      if (this.connectingSessions.get(server) === connection) {
        this.connectingSessions.delete(server);
      }
    }
  }

  private async connectSession(
    server: McpToolRequest['server'],
  ): Promise<McpSession> {
    const session = await this.sessionFactory.connect(server);

    if (this.closed) {
      await this.safeClose(session);
      throw new Error('MCP client is closed');
    }
    this.sessions.set(server, session);
    return session;
  }

  private evictSession(
    server: McpToolRequest['server'],
    session: McpSession,
  ): void {
    if (this.sessions.get(server) === session) {
      this.sessions.delete(server);
    }
    // Fire-and-forget: a hanging close must not delay the original failure.
    void this.safeClose(session);
  }

  private async safeClose(session: McpSession): Promise<void> {
    try {
      await session.close();
    } catch {
      // Cleanup is best-effort and must not hide the original failure.
    }
  }
}
