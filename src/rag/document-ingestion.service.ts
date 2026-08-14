import { createHash } from 'node:crypto';
import { basename, extname } from 'node:path';

import { chunkText, type ChunkTextOptions } from './chunk-text.js';
import type { LocalDocumentLoader } from './local-document-loader.js';
import type { VectorDocument, VectorStorePort } from './vector-store.port.js';

export interface IngestionResult {
  document: string;
  chunks: number;
}

function createChunkId(
  document: string,
  page: number | undefined,
  chunk: number,
  text: string,
): string {
  const stem = basename(document, extname(document)).replace(
    /[^a-zA-Z0-9-]/g,
    '-',
  );
  const pagePart = page === undefined ? 'document' : `p${page}`;
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 12);

  return `${stem}-${pagePart}-c${chunk}-${hash}`;
}

export class DocumentIngestionService {
  constructor(
    private readonly loader: LocalDocumentLoader,
    private readonly vectorStore: VectorStorePort,
    private readonly chunkOptions: ChunkTextOptions = {
      chunkSize: 1_200,
      overlap: 200,
    },
  ) {}

  async ingest(path: string): Promise<IngestionResult> {
    const pages = await this.loader.load(path);
    const documents: VectorDocument[] = pages.flatMap((page) =>
      chunkText(page.text, this.chunkOptions).map((text, chunk) => ({
        id: createChunkId(
          page.metadata.document,
          page.metadata.page,
          chunk,
          text,
        ),
        text,
        metadata: {
          ...page.metadata,
          chunk,
        },
      })),
    );

    if (documents.length > 0) {
      await this.vectorStore.addDocuments(documents);
    }

    return {
      document: pages[0]?.metadata.document ?? basename(path),
      chunks: documents.length,
    };
  }
}
