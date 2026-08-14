export interface McpToolRequest {
  server: 'yahoo-finance' | 'tavily-search';
  tool: string;
  arguments: Record<string, unknown>;
}

export interface McpToolPort {
  callTool(request: McpToolRequest): Promise<unknown>;
  close(): Promise<void>;
}
