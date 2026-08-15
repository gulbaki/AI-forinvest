import type { Document } from '@langchain/core/documents';

import type { AgentResult } from '../analysis/agent-result.js';
import type { RetrieverService } from './retriever.service.js';

export interface RagAgentInput {
  query: string;
  tickers: string[];
}

function chunkIdOf(result: Document): string {
  const metadata = result.metadata as Record<string, unknown>;
  const chunkId = metadata['chunkId'];

  return result.id ?? (typeof chunkId === 'string' ? chunkId : 'unknown-chunk');
}

export class RagAgent {
  constructor(private readonly retriever: RetrieverService) {}

  async run(input: RagAgentInput): Promise<AgentResult> {
    const filter =
      input.tickers.length === 1 ? { ticker: input.tickers[0] ?? '' } : undefined;
    const results = await this.retriever.retrieve(input.query, filter);

    return {
      summary: results
        .map((result) => `[${chunkIdOf(result)}] ${result.pageContent}`)
        .join('\n\n'),
      sources: results.map((result) => {
        const metadata = result.metadata as Record<string, unknown>;
        const documentValue = metadata['document'];
        const pageValue = metadata['page'];
        const document =
          typeof documentValue === 'string'
            ? documentValue
            : 'Unknown document';
        const page = typeof pageValue === 'number' ? pageValue : undefined;

        return {
          id: chunkIdOf(result),
          kind: 'document' as const,
          title: page === undefined ? document : `${document}, page ${page}`,
          document,
          page,
          excerpt: result.pageContent.slice(0, 500),
        };
      }),
      warnings:
        results.length === 0
          ? ['No relevant document chunks were retrieved.']
          : [],
    };
  }
}
