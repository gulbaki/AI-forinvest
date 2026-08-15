import type { McpToolPort, McpToolRequest } from './mcp-tool.port.js';

/**
 * Structural view of a LangChain tool as returned by
 * `MultiServerMCPClient#getTools`. `@langchain/mcp-adapters` resolves MCP
 * `isError` results into a thrown error (see `_convertCallToolResult` in
 * `@langchain/mcp-adapters/dist/tools.js`), so no separate error-result
 * check is needed here.
 */
export interface McpToolHandle {
  readonly name: string;
  invoke(
    input: Record<string, unknown>,
    config?: { timeout?: number },
  ): Promise<unknown>;
}

/**
 * Minimal structural view of `MultiServerMCPClient` (from
 * `@langchain/mcp-adapters`) that this adapter depends on, so tests can
 * supply a fake instead of a real client.
 */
export interface McpMultiServerClient {
  getTools(...servers: string[]): Promise<McpToolHandle[]>;
  close(): Promise<void>;
}

/**
 * Adapts a `MultiServerMCPClient` to the repository's `McpToolPort`.
 *
 * Tools are loaded lazily per server on first use and cached by name.
 * `@langchain/mcp-adapters` only prefixes tool names with the server name
 * when `prefixToolNameWithServerName` is enabled on the client config; this
 * class relies on that option staying disabled (the library default), so
 * tool names are looked up unprefixed.
 */
export class LangchainMcpToolClient implements McpToolPort {
  private readonly toolsByServer = new Map<
    McpToolRequest['server'],
    Map<string, McpToolHandle>
  >();

  constructor(
    private readonly client: McpMultiServerClient,
    private readonly timeoutMs: number,
  ) {}

  async callTool(request: McpToolRequest): Promise<unknown> {
    const tool = await this.resolveTool(request.server, request.tool);
    try {
      const result = await tool.invoke(request.arguments, {
        timeout: this.timeoutMs,
      });
      return wrapMcpResult(result);
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : String(error));
    }
  }

  async close(): Promise<void> {
    await this.client.close();
  }

  private async resolveTool(
    server: McpToolRequest['server'],
    toolName: string,
  ): Promise<McpToolHandle> {
    let tools = this.toolsByServer.get(server);
    if (!tools) {
      const loaded = await this.client.getTools(server);
      tools = new Map(loaded.map((tool) => [tool.name, tool]));
      this.toolsByServer.set(server, tools);
    }

    const tool = tools.get(toolName);
    if (!tool) {
      throw new Error(`Unknown MCP tool "${toolName}" on server "${server}"`);
    }
    return tool;
  }
}

/**
 * `DynamicStructuredTool#invoke` returns one of three shapes for a
 * successful call (see `_convertCallToolResult` /
 * `_toolOutputToContentBlocks` in `@langchain/mcp-adapters/dist/tools.js`):
 * a plain string for a single text content block; a single content-block
 * object (`{ type: 'text', text, ... }`) when the MCP result also carried
 * `structuredContent`/`_meta` (confirmed live against the Yahoo Finance MCP
 * server, whose `get_stock_info` result includes `structuredContent`); or
 * an array of content blocks for multi-block results. `mcp-content.ts`
 * expects a `CallToolResult`-shaped `{ content: [...] }` value, so all three
 * are normalized back into that shape; text blocks round-trip as
 * `{ type: 'text', text }`, which `extractMcpText` already understands.
 */
function wrapMcpResult(result: unknown): unknown {
  if (typeof result === 'string') {
    return { content: [{ type: 'text', text: result }] };
  }
  if (Array.isArray(result)) {
    return { content: result };
  }
  if (isContentBlock(result)) {
    return { content: [result] };
  }
  return result;
}

function isContentBlock(value: unknown): value is { type: string } {
  return typeof value === 'object' && value !== null && 'type' in value;
}
