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

function toHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  const candidate = value.trim();
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? candidate
      : undefined;
  } catch {
    return undefined;
  }
}

function toNewsItem(value: unknown): NewsItem | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  const url = toHttpUrl(record.url);
  if (title.length === 0 || url === undefined) {
    return undefined;
  }

  return {
    title,
    url,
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
  const lines = text.split(/\r?\n/);
  const items: NewsItem[] = [];

  const readHeader = (
    index: number,
  ):
    | { title: string; url: string; contentLine: number; firstContent: string }
    | undefined => {
    if (index > 0 && lines[index - 1]?.trim().length !== 0) {
      return undefined;
    }
    const titleLine = lines[index];
    if (titleLine === undefined || !titleLine.startsWith('Title: ')) {
      return undefined;
    }
    const title = titleLine.slice('Title: '.length).trim();
    if (title.length === 0) {
      return undefined;
    }

    let cursor = index + 1;
    if (lines[cursor]?.startsWith('ID: ')) {
      cursor += 1;
    }
    const urlLine = lines[cursor];
    const url = toHttpUrl(urlLine?.slice('URL: '.length));
    if (urlLine === undefined || !urlLine.startsWith('URL: ') || url === undefined) {
      return undefined;
    }
    cursor += 1;

    const contentLine = lines[cursor];
    if (contentLine === undefined || !contentLine.startsWith('Content:')) {
      return undefined;
    }

    return {
      title,
      url,
      contentLine: cursor,
      firstContent: contentLine.slice('Content:'.length).trimStart(),
    };
  };

  for (let index = 0; index < lines.length; index += 1) {
    const header = readHeader(index);
    if (header === undefined) {
      continue;
    }

    let nextHeaderIndex = lines.length;
    for (let cursor = header.contentLine + 1; cursor < lines.length; cursor += 1) {
      if (readHeader(cursor) !== undefined) {
        nextHeaderIndex = cursor;
        break;
      }
    }

    const contentLines = [
      header.firstContent,
      ...lines.slice(header.contentLine + 1, nextHeaderIndex),
    ];
    while (contentLines.at(-1)?.trim().length === 0) {
      contentLines.pop();
    }
    const description = contentLines.join('\n').trim();
    items.push({
      title: header.title,
      url: header.url,
      description: description.length > 0 ? description : undefined,
    });
    index = nextHeaderIndex - 1;
  }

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
