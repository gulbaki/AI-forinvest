import { createHash } from 'node:crypto';
import { basename, extname } from 'node:path';

import { Document } from '@langchain/core/documents';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';

import type { DocumentLoaderPort } from './local-document-loader.js';
import type { VectorStorePort } from './vector-store.port.js';

export interface IngestionResult {
  document: string;
  chunks: number;
}

export interface FinancialDocumentMetadata {
  ticker?: string;
  company?: string;
  year?: number;
  documentType?: string;
}

export interface ChunkOptions {
  chunkSize: number;
  chunkOverlap: number;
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

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

export class DocumentIngestionService {
  private readonly splitter: RecursiveCharacterTextSplitter;

  constructor(
    private readonly loader: DocumentLoaderPort,
    private readonly vectorStore: VectorStorePort,
    chunkOptions: ChunkOptions = { chunkSize: 1_200, chunkOverlap: 200 },
  ) {
    this.splitter = new RecursiveCharacterTextSplitter(chunkOptions);
  }

  async ingest(
    path: string,
    documentMetadata: FinancialDocumentMetadata = {},
  ): Promise<IngestionResult> {
    const pages = await this.loader.load(path);
    const chunks = await this.splitter.splitDocuments(pages);

    const chunkIndexByPage = new Map<string, number>();
    const documents = chunks.map((chunk) => {
      const metadata = chunk.metadata as Record<string, unknown>;
      const documentName =
        stringOrUndefined(metadata['document']) ?? basename(path);
      const sourcePath = stringOrUndefined(metadata['sourcePath']) ?? path;
      const page = numberOrUndefined(metadata['page']);

      const pageKey = `${documentName}#${page ?? 'document'}`;
      const chunkIndex = chunkIndexByPage.get(pageKey) ?? 0;
      chunkIndexByPage.set(pageKey, chunkIndex + 1);

      const id = createChunkId(documentName, page, chunkIndex, chunk.pageContent);

      // Rebuilt flat: Chroma rejects nested metadata such as the splitter's
      // loc.lines or the PDF loader's pdf info object.
      return new Document({
        id,
        pageContent: chunk.pageContent,
        metadata: {
          document: documentName,
          sourcePath,
          ...(page === undefined ? {} : { page }),
          ...documentMetadata,
          chunk: chunkIndex,
          chunkId: id,
        },
      });
    });

    if (documents.length > 0) {
      await this.vectorStore.addDocuments(documents, {
        ids: documents.map((document) => document.id ?? ''),
      });
    }

    return {
      document:
        stringOrUndefined(
          (pages[0]?.metadata as Record<string, unknown> | undefined)?.[
            'document'
          ],
        ) ?? basename(path),
      chunks: documents.length,
    };
  }
}
