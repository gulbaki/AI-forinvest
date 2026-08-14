import { RagAgent } from './rag-agent.js';
import type { VectorStorePort } from './vector-store.port.js';
import { RetrieverService } from './retriever.service.js';

describe('RagAgent', () => {
  it('preserves document and page citations', async () => {
    const vectorStore: VectorStorePort = {
      addDocuments: jest.fn(),
      search: jest.fn().mockResolvedValue([
        {
          id: 'msft-p9-c1',
          text: 'Competition and cybersecurity are material risk factors.',
          metadata: { document: 'MSFT-2023.pdf', page: 9, chunk: 1 },
          score: 0.91,
        },
      ]),
    };
    const agent = new RagAgent(new RetrieverService(vectorStore));

    const result = await agent.run({ query: 'What are MSFT risk factors?' });

    expect(result.summary).toContain('Competition and cybersecurity');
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
});
