import { Document } from '@langchain/core/documents';

import { DocumentIngestionService } from './document-ingestion.service.js';
import type { DocumentLoaderPort } from './local-document-loader.js';
import type { VectorStorePort } from './vector-store.port.js';

describe('DocumentIngestionService', () => {
  it('chunks pages and stores flat citable metadata with stable ids', async () => {
    const loader: DocumentLoaderPort = {
      load: jest.fn().mockResolvedValue([
        new Document({
          pageContent:
            'Apple reported strong revenue growth. Services expanded again.',
          metadata: {
            document: 'AAPL-2023.pdf',
            sourcePath: '/reports/AAPL-2023.pdf',
            page: 7,
          },
        }),
      ]),
    };
    const stored: Document[][] = [];
    const storedIds: (string[] | undefined)[] = [];
    const vectorStore: VectorStorePort = {
      addDocuments: jest.fn((documents: Document[], options) => {
        stored.push(documents);
        storedIds.push(options?.ids);
        return Promise.resolve();
      }),
      similaritySearch: jest.fn(),
    };
    const service = new DocumentIngestionService(loader, vectorStore, {
      chunkSize: 45,
      chunkOverlap: 0,
    });

    const result = await service.ingest('/reports/AAPL-2023.pdf', {
      ticker: 'AAPL',
      company: 'Apple',
      year: 2023,
      documentType: '10-k',
    });

    expect(result.document).toBe('AAPL-2023.pdf');
    expect(result.chunks).toBeGreaterThan(1);

    const documents = stored[0] ?? [];
    expect(storedIds[0]).toEqual(documents.map((document) => document.id));
    documents.forEach((document, index) => {
      expect(document.id).toMatch(
        new RegExp(`^AAPL-2023-p7-c${index}-[a-f0-9]{12}$`),
      );
      expect(document.metadata).toEqual({
        document: 'AAPL-2023.pdf',
        sourcePath: '/reports/AAPL-2023.pdf',
        page: 7,
        ticker: 'AAPL',
        company: 'Apple',
        year: 2023,
        documentType: '10-k',
        chunk: index,
        chunkId: document.id,
      });
    });
  });

  it('skips the vector store when a document produces no chunks', async () => {
    const loader: DocumentLoaderPort = {
      load: jest.fn().mockResolvedValue([]),
    };
    const addDocuments = jest.fn();
    const service = new DocumentIngestionService(loader, {
      addDocuments,
      similaritySearch: jest.fn(),
    });

    const result = await service.ingest('/reports/empty.md');

    expect(result).toEqual({ document: 'empty.md', chunks: 0 });
    expect(addDocuments).not.toHaveBeenCalled();
  });
});
