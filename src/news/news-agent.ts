import type { AgentResult } from '../analysis/agent-result.js';
import { extractMcpJsonValues, extractMcpTexts } from '../mcp/mcp-content.js';
import type { McpToolPort } from '../mcp/mcp-tool.port.js';

export interface NewsAgentInput {
  query: string;
  tickers: string[];
}

interface NewsItem {
  title: string;
  url: string;
  description?: string;
}

function toNewsItem(value: unknown): NewsItem | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  if (typeof record.title !== 'string' || typeof record.url !== 'string') {
    return undefined;
  }

  return {
    title: record.title,
    url: record.url,
    description:
      typeof record.description === 'string' ? record.description : undefined,
  };
}

function extractNewsItems(value: unknown): NewsItem[] {
  const parsedValues = extractMcpJsonValues(value);
  if (
    typeof value === 'object' &&
    value !== null &&
    'structuredContent' in value
  ) {
    parsedValues.push(
      (value as { structuredContent?: unknown }).structuredContent,
    );
  }
  const candidates = parsedValues.flatMap((parsed): unknown[] => {
    if (Array.isArray(parsed)) {
      return parsed;
    }
    if (typeof parsed === 'object' && parsed !== null && 'results' in parsed) {
      const results = (parsed as { results?: unknown }).results;
      return Array.isArray(results) ? results : [];
    }
    return [parsed];
  });

  return candidates
    .map(toNewsItem)
    .filter((item): item is NewsItem => item !== undefined);
}

export class NewsAgent {
  constructor(private readonly mcp: McpToolPort) {}

  async run(input: NewsAgentInput): Promise<AgentResult> {
    const searchQuery = [...input.tickers, input.query].join(' ').trim();
    const response = await this.mcp.callTool({
      server: 'brave-search',
      tool: 'brave_news_search',
      arguments: { query: searchQuery, count: 10, freshness: 'pw' },
    });
    const items = extractNewsItems(response);
    const fallbackText = extractMcpTexts(response).join('\n');

    return {
      summary:
        items.length > 0
          ? items
              .map(
                (item, index) =>
                  `[news-${index + 1}] ${item.title}: ${item.description ?? ''}`,
              )
              .join('\n')
          : fallbackText,
      sources: items.map((item, index) => ({
        id: `news-${index + 1}`,
        kind: 'news' as const,
        title: item.title,
        url: item.url,
        excerpt: item.description,
      })),
      warnings:
        items.length === 0
          ? ['News response did not contain citable URLs.']
          : [],
    };
  }
}
