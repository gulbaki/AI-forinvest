import type { AgentResult } from '../analysis/agent-result.js';
import type { RetrieverService } from './retriever.service.js';

export interface RagAgentInput {
  query: string;
}

export class RagAgent {
  constructor(private readonly retriever: RetrieverService) {}

  async run(input: RagAgentInput): Promise<AgentResult> {
    const results = await this.retriever.retrieve(input.query);

    return {
      summary: results
        .map((result) => `[${result.id}] ${result.text}`)
        .join('\n\n'),
      sources: results.map((result) => {
        const documentValue = result.metadata.document;
        const pageValue = result.metadata.page;
        const document =
          typeof documentValue === 'string'
            ? documentValue
            : 'Unknown document';
        const page = typeof pageValue === 'number' ? pageValue : undefined;

        return {
          id: result.id,
          kind: 'document' as const,
          title: page === undefined ? document : `${document}, page ${page}`,
          document,
          page,
          excerpt: result.text.slice(0, 500),
        };
      }),
      warnings:
        results.length === 0
          ? ['No relevant document chunks were retrieved.']
          : [],
    };
  }
}
