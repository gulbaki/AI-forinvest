import { RetrieverService } from './retriever.service.js';
import type { VectorStorePort } from './vector-store.port.js';

describe('RetrieverService', () => {
  it('uses the configured result limit', async () => {
    const similaritySearch = jest.fn().mockResolvedValue([]);
    const vectorStore: VectorStorePort = {
      addDocuments: jest.fn(),
      similaritySearch,
    };
    const retriever = new RetrieverService(vectorStore, 4);

    await retriever.retrieve('What are MSFT risk factors?', {
      ticker: 'MSFT',
    });

    expect(similaritySearch).toHaveBeenCalledWith(
      'What are MSFT risk factors?',
      4,
      { ticker: 'MSFT' },
    );
  });
});
