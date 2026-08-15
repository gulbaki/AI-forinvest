import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

import { DocxLoader } from '@langchain/community/document_loaders/fs/docx';
import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { Document } from '@langchain/core/documents';

export interface DocumentLoaderPort {
  load(path: string): Promise<Document[]>;
}

export type FileLoaderFactory = (path: string) => {
  load(): Promise<Document[]>;
};

function pageNumberFrom(metadata: Record<string, unknown>): number | undefined {
  const loc = metadata['loc'];
  if (typeof loc !== 'object' || loc === null) {
    return undefined;
  }
  const pageNumber = (loc as Record<string, unknown>)['pageNumber'];
  return typeof pageNumber === 'number' ? pageNumber : undefined;
}

export class LocalDocumentLoader implements DocumentLoaderPort {
  constructor(
    private readonly createPdfLoader: FileLoaderFactory = (path) =>
      new PDFLoader(path, { splitPages: true }),
    private readonly createDocxLoader: FileLoaderFactory = (path) =>
      new DocxLoader(path),
  ) {}

  async load(path: string): Promise<Document[]> {
    const extension = extname(path).toLowerCase();
    const document = basename(path);

    if (extension === '.pdf') {
      const pages = await this.createPdfLoader(path).load();
      // Chroma only accepts flat primitive metadata, so the loader's nested
      // metadata (pdf info, loc) is reduced to the fields we cite.
      return pages.map(
        (page, index) =>
          new Document({
            pageContent: page.pageContent,
            metadata: {
              document,
              sourcePath: path,
              page: pageNumberFrom(page.metadata) ?? index + 1,
            },
          }),
      );
    }

    if (extension === '.docx') {
      const parts = await this.createDocxLoader(path).load();
      return parts.map(
        (part) =>
          new Document({
            pageContent: part.pageContent,
            metadata: { document, sourcePath: path },
          }),
      );
    }

    if (extension !== '.md' && extension !== '.txt') {
      throw new Error(`Unsupported document extension: ${extension}`);
    }

    return [
      new Document({
        pageContent: await readFile(path, 'utf8'),
        metadata: { document, sourcePath: path },
      }),
    ];
  }
}
