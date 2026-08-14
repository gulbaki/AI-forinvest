import {
  createGeminiEmbeddingProvider,
  GeminiEmbeddingProvider,
} from './gemini-embedding-provider.js';

describe('GeminiEmbeddingProvider', () => {
  it('uses retrieval-specific task types for documents and queries', async () => {
    const embedContent = jest
      .fn()
      .mockResolvedValueOnce({
        embeddings: [{ values: [1, 2] }, { values: [3, 4] }],
      })
      .mockResolvedValueOnce({ embeddings: [{ values: [5, 6] }] });
    const provider = new GeminiEmbeddingProvider(
      { models: { embedContent } },
      'gemini-embedding-001',
    );

    await expect(
      provider.embedDocuments(['AAPL report', 'MSFT report']),
    ).resolves.toEqual([
      [1, 2],
      [3, 4],
    ]);
    await expect(provider.embedQuery('technology trends')).resolves.toEqual([
      5, 6,
    ]);
    expect(embedContent).toHaveBeenNthCalledWith(1, {
      model: 'gemini-embedding-001',
      contents: ['AAPL report', 'MSFT report'],
      config: { taskType: 'RETRIEVAL_DOCUMENT' },
    });
    expect(embedContent).toHaveBeenNthCalledWith(2, {
      model: 'gemini-embedding-001',
      contents: ['technology trends'],
      config: { taskType: 'RETRIEVAL_QUERY' },
    });
  });

  it('rejects incomplete embedding responses', async () => {
    const provider = new GeminiEmbeddingProvider(
      {
        models: {
          embedContent: jest
            .fn()
            .mockResolvedValue({ embeddings: [{ values: undefined }] }),
        },
      },
      'gemini-embedding-001',
    );

    await expect(provider.embedQuery('query')).rejects.toThrow(
      'Gemini returned an invalid embedding response',
    );
  });

  it('creates the SDK client without exposing the API key elsewhere', () => {
    const client = { models: { embedContent: jest.fn() } };
    const clientFactory = jest.fn().mockReturnValue(client);

    const provider = createGeminiEmbeddingProvider(
      {
        GEMINI_API_KEY: 'secret',
        GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
      },
      clientFactory,
    );

    expect(provider).toBeInstanceOf(GeminiEmbeddingProvider);
    expect(clientFactory).toHaveBeenCalledWith({ apiKey: 'secret' });
  });
});
