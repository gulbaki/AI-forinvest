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

export class McpTimeoutError extends Error {
  constructor(operation: string, timeoutMs: number) {
    super(`${operation} timed out after ${timeoutMs}ms`);
    this.name = 'McpTimeoutError';
  }
}

export class McpToolExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'McpToolExecutionError';
  }
}

export function isTransientMcpError(error: unknown): boolean {
  if (error instanceof McpTimeoutError) {
    return true;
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

async function withTimeout<T>(
  operation: Promise<T>,
  label: string,
  timeoutMs: number,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new McpTimeoutError(label, timeoutMs)),
      timeoutMs,
    );
  });

  try {
    return await Promise.race([operation, timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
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
    private readonly timeoutMs = 15_000,
  ) {}

  async callTool(request: McpToolRequest): Promise<unknown> {
    if (this.closed) {
      throw new Error('MCP client is closed');
    }

    return runWithRetry(
      async () => {
        const session = await this.getSession(request.server);
        try {
          const result = await withTimeout(
            session.callTool(request),
            `${request.server}.${request.tool}`,
            this.timeoutMs,
          );
          assertSuccessfulResult(result);
          return result;
        } catch (error) {
          await this.evictSession(request.server, session);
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
    const pendingSession = this.sessionFactory.connect(server);
    let session: McpSession;

    try {
      session = await withTimeout(
        pendingSession,
        `${server}.connect`,
        this.timeoutMs,
      );
    } catch (error) {
      void pendingSession
        .then(async (session) => this.safeClose(session))
        .catch(() => undefined);
      throw error;
    }

    if (this.closed) {
      await this.safeClose(session);
      throw new Error('MCP client is closed');
    }
    this.sessions.set(server, session);
    return session;
  }

  private async evictSession(
    server: McpToolRequest['server'],
    session: McpSession,
  ): Promise<void> {
    if (this.sessions.get(server) === session) {
      this.sessions.delete(server);
    }
    await this.safeClose(session);
  }

  private async safeClose(session: McpSession): Promise<void> {
    try {
      await withTimeout(session.close(), 'mcp.session.close', this.timeoutMs);
    } catch {
      // Cleanup is best-effort and must not hide the original failure.
    }
  }
}
