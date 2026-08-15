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

  it('splits document embedding into batches of at most 100 texts', async () => {
    const embedContent = jest.fn(
      (request: { contents: string[] }): Promise<unknown> =>
        Promise.resolve({
          embeddings: request.contents.map((text) => ({
            values: [text.length],
          })),
        }),
    );
    const provider = new GeminiEmbeddingProvider(
      { models: { embedContent } } as never,
      'gemini-embedding-001',
    );
    const texts = Array.from({ length: 250 }, (_, index) => `chunk-${index}`);

    const embeddings = await provider.embedDocuments(texts);

    expect(embeddings).toHaveLength(250);
    expect(embedContent).toHaveBeenCalledTimes(3);
    const batchSizes = embedContent.mock.calls.map(
      (call) => call[0].contents.length,
    );
    expect(batchSizes).toEqual([100, 100, 50]);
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
