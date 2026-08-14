import { ChromaVectorStore } from './chroma-vector-store.js';
import type { EmbeddingPort } from './embedding.port.js';

describe('ChromaVectorStore', () => {
  it('upserts embedded documents and maps similarity results', async () => {
    const collection = {
      upsert: jest.fn().mockResolvedValue(undefined),
      query: jest.fn().mockResolvedValue({
        ids: [['chunk-1']],
        documents: [['AAPL revenue increased']],
        metadatas: [[{ document: 'AAPL-2023.pdf', page: 12 }]],
        distances: [[0.25]],
      }),
    };
    const client = {
      getOrCreateCollection: jest.fn().mockResolvedValue(collection),
    };
    const embeddings: EmbeddingPort = {
      embedDocuments: jest.fn().mockResolvedValue([[0.1, 0.2]]),
      embedQuery: jest.fn().mockResolvedValue([0.3, 0.4]),
    };
    const store = new ChromaVectorStore(
      client,
      embeddings,
      'financial-reports',
    );

    await store.addDocuments([
      {
        id: 'chunk-1',
        text: 'AAPL revenue increased',
        metadata: { document: 'AAPL-2023.pdf', page: 12 },
      },
    ]);
    await expect(store.search('AAPL performance', 3)).resolves.toEqual([
      {
        id: 'chunk-1',
        text: 'AAPL revenue increased',
        metadata: { document: 'AAPL-2023.pdf', page: 12 },
        score: 0.8,
      },
    ]);
    expect(client.getOrCreateCollection).toHaveBeenCalledWith({
      name: 'financial-reports',
      embeddingFunction: null,
    });
    expect(collection.upsert).toHaveBeenCalledWith({
      ids: ['chunk-1'],
      documents: ['AAPL revenue increased'],
      metadatas: [{ document: 'AAPL-2023.pdf', page: 12 }],
      embeddings: [[0.1, 0.2]],
    });
    expect(collection.query).toHaveBeenCalledWith({
      queryEmbeddings: [[0.3, 0.4]],
      nResults: 3,
      include: ['documents', 'metadatas', 'distances'],
    });
  });
});
