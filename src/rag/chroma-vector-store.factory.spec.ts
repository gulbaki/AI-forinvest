import { createChromaVectorStore } from './chroma-vector-store.factory.js';

describe('createChromaVectorStore', () => {
  it('maps an HTTP Chroma URL to client connection settings', () => {
    const client = { getOrCreateCollection: jest.fn() };
    const clientFactory = jest.fn().mockReturnValue(client);
    const embeddings = {
      embedDocuments: jest.fn(),
      embedQuery: jest.fn(),
    };

    createChromaVectorStore(
      { CHROMA_URL: 'http://chroma:8123' },
      embeddings,
      clientFactory,
    );

    expect(clientFactory).toHaveBeenCalledWith({
      host: 'chroma',
      port: 8123,
      ssl: false,
    });
  });

  it('rejects Chroma URLs with a path', () => {
    expect(() =>
      createChromaVectorStore(
        { CHROMA_URL: 'http://localhost:8000/api' },
        { embedDocuments: jest.fn(), embedQuery: jest.fn() },
        jest.fn(),
      ),
    ).toThrow('CHROMA_URL must not contain a path');
  });
});
