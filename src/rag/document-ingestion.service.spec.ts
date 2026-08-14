import { DocumentIngestionService } from './document-ingestion.service.js';
import type { LocalDocumentLoader } from './local-document-loader.js';
import type {
  VectorDocument,
  VectorStorePort,
} from './vector-store.port.js';

describe('DocumentIngestionService', () => {
  it('chunks pages and preserves source metadata', async () => {
    const loader = {
      load: jest.fn().mockResolvedValue([
        {
          text: 'abcdefghij',
          metadata: {
            document: 'AAPL-2023.pdf',
            sourcePath: '/reports/AAPL-2023.pdf',
            page: 7,
          },
        },
      ]),
    } as unknown as LocalDocumentLoader;
    const stored: VectorDocument[][] = [];
    const vectorStore: VectorStorePort = {
      addDocuments: jest.fn((documents) => {
        stored.push(documents);
        return Promise.resolve();
      }),
      search: jest.fn(),
    };
    const service = new DocumentIngestionService(loader, vectorStore, {
      chunkSize: 6,
      overlap: 2,
    });

    const result = await service.ingest('/reports/AAPL-2023.pdf');

    expect(result).toEqual({ document: 'AAPL-2023.pdf', chunks: 2 });
    expect(stored[0]?.[0]?.id).toMatch(
      /^AAPL-2023-p7-c0-[a-f0-9]{12}$/,
    );
    expect(stored[0]?.[1]?.id).toMatch(
      /^AAPL-2023-p7-c1-[a-f0-9]{12}$/,
    );
    expect(
      stored[0]?.map((document) => ({
        text: document.text,
        metadata: document.metadata,
      })),
    ).toEqual([
      {
        text: 'abcdef',
        metadata: {
          document: 'AAPL-2023.pdf',
          sourcePath: '/reports/AAPL-2023.pdf',
          page: 7,
          chunk: 0,
        },
      },
      {
        text: 'efghij',
        metadata: {
          document: 'AAPL-2023.pdf',
          sourcePath: '/reports/AAPL-2023.pdf',
          page: 7,
          chunk: 1,
        },
      },
    ]);
  });
});
