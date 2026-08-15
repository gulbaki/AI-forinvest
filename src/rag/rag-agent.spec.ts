import { Document } from '@langchain/core/documents';

import { RagAgent } from './rag-agent.js';
import type { VectorStorePort } from './vector-store.port.js';
import { RetrieverService } from './retriever.service.js';

describe('RagAgent', () => {
  it('preserves document and page citations', async () => {
    const similaritySearch = jest.fn().mockResolvedValue([
      new Document({
        id: 'msft-p9-c1',
        pageContent:
          'Competition and cybersecurity are material risk factors.',
        metadata: {
          document: 'MSFT-2023.pdf',
          page: 9,
          chunk: 1,
          chunkId: 'msft-p9-c1',
        },
      }),
    ]);
    const vectorStore: VectorStorePort = {
      addDocuments: jest.fn(),
      similaritySearch,
    };
    const agent = new RagAgent(new RetrieverService(vectorStore));

    const result = await agent.run({
      query: 'What are MSFT risk factors?',
      tickers: ['MSFT'],
    });

    expect(result.summary).toContain('Competition and cybersecurity');
    expect(similaritySearch).toHaveBeenCalledWith(
      'What are MSFT risk factors?',
      5,
      { ticker: 'MSFT' },
    );
    expect(result.sources).toEqual([
      {
        id: 'msft-p9-c1',
        kind: 'document',
        title: 'MSFT-2023.pdf, page 9',
        document: 'MSFT-2023.pdf',
        page: 9,
        excerpt: 'Competition and cybersecurity are material risk factors.',
      },
    ]);
  });

  it('falls back to the chunkId metadata when the store omits document ids', async () => {
    const vectorStore: VectorStorePort = {
      addDocuments: jest.fn(),
      similaritySearch: jest.fn().mockResolvedValue([
        new Document({
          pageContent: 'Industry outlook.',
          metadata: { document: 'outlook.pdf', chunkId: 'outlook-p1-c0' },
        }),
      ]),
    };
    const agent = new RagAgent(new RetrieverService(vectorStore));

    const result = await agent.run({
      query: 'Tech sector trends?',
      tickers: [],
    });

    expect(result.sources[0]?.id).toBe('outlook-p1-c0');
  });
});
