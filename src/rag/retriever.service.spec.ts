import { RetrieverService } from './retriever.service.js';
import type { VectorStorePort } from './vector-store.port.js';

describe('RetrieverService', () => {
  it('uses the configured result limit', async () => {
    const search = jest.fn().mockResolvedValue([]);
    const vectorStore: VectorStorePort = {
      addDocuments: jest.fn(),
      search,
    };
    const retriever = new RetrieverService(vectorStore, 4);

    await retriever.retrieve('What are MSFT risk factors?');

    expect(search).toHaveBeenCalledWith(
      'What are MSFT risk factors?',
      4,
    );
  });
});
