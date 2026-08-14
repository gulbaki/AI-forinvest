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

function extractTavilyTextItems(text: string): NewsItem[] {
  const items: NewsItem[] = [];
  let current: Partial<NewsItem> | undefined;
  let readingContent = false;

  const finishCurrent = (): void => {
    if (current?.title !== undefined && current.url !== undefined) {
      items.push({
        title: current.title,
        url: current.url,
        description: current.description,
      });
    }
  };

  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('Title: ')) {
      finishCurrent();
      current = { title: line.slice('Title: '.length).trim() };
      readingContent = false;
      continue;
    }
    if (current === undefined) {
      continue;
    }
    if (line.startsWith('URL: ')) {
      current.url = line.slice('URL: '.length).trim();
      readingContent = false;
      continue;
    }
    if (line.startsWith('Content: ')) {
      current.description = line.slice('Content: '.length).trim();
      readingContent = true;
      continue;
    }
    if (/^(?:ID|Raw Content|Favicon): /.test(line)) {
      readingContent = false;
      continue;
    }
    if (readingContent && line.trim().length > 0) {
      current.description = [current.description, line.trim()]
        .filter((part): part is string => part !== undefined)
        .join('\n');
    }
  }

  finishCurrent();
  return items;
}

function uniqueNewsItems(items: NewsItem[]): NewsItem[] {
  return [...new Map(items.map((item) => [item.url, item])).values()];
}

export class NewsAgent {
  constructor(private readonly mcp: McpToolPort) {}

  async run(input: NewsAgentInput): Promise<AgentResult> {
    const searchQuery = [...input.tickers, input.query].join(' ').trim();
    const response = await this.mcp.callTool({
      server: 'tavily-search',
      tool: 'tavily_search',
      arguments: {
        query: searchQuery,
        search_depth: 'basic',
        topic: 'general',
        time_range: 'week',
        max_results: 10,
        include_raw_content: false,
      },
    });
    const responseTexts = extractMcpTexts(response);
    const items = uniqueNewsItems([
      ...extractNewsItems(response),
      ...responseTexts.flatMap(extractTavilyTextItems),
    ]);
    const fallbackText = responseTexts.join('\n');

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
