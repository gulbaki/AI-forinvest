import { runWithRetry } from '../common/resilience/retry.js';
import type {
  McpToolPort,
  McpToolRequest,
} from './mcp-tool.port.js';

export interface McpSession {
  callTool(request: McpToolRequest): Promise<unknown>;
  close(): Promise<void>;
}

export interface McpSessionFactory {
  connect(server: McpToolRequest['server']): Promise<McpSession>;
}

export class ManagedMcpToolClient implements McpToolPort {
  private readonly sessions = new Map<McpToolRequest['server'], McpSession>();

  constructor(
    private readonly sessionFactory: McpSessionFactory,
    private readonly shouldRetry: (error: unknown) => boolean,
  ) {}

  async callTool(request: McpToolRequest): Promise<unknown> {
    const session = await this.getSession(request.server);

    return runWithRetry(() => session.callTool(request), {
      maxAttempts: 2,
      shouldRetry: this.shouldRetry,
    });
  }

  async close(): Promise<void> {
    await Promise.all(
      [...this.sessions.values()].map(async (session) => session.close()),
    );
    this.sessions.clear();
  }

  private async getSession(
    server: McpToolRequest['server'],
  ): Promise<McpSession> {
    const existing = this.sessions.get(server);
    if (existing) {
      return existing;
    }

    const session = await this.sessionFactory.connect(server);
    this.sessions.set(server, session);
    return session;
  }
}
