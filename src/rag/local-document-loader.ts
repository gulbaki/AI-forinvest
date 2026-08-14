import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

export interface LoadedDocumentPage {
  text: string;
  metadata: {
    document: string;
    sourcePath: string;
    page?: number;
  };
}

export interface PdfTextExtractor {
  extractPages(path: string): Promise<string[]>;
}

export class LocalDocumentLoader {
  constructor(private readonly pdfTextExtractor: PdfTextExtractor) {}

  async load(path: string): Promise<LoadedDocumentPage[]> {
    const extension = extname(path).toLowerCase();

    if (extension === '.pdf') {
      const pages = await this.pdfTextExtractor.extractPages(path);
      return pages.map((text, index) => ({
        text,
        metadata: {
          document: basename(path),
          sourcePath: path,
          page: index + 1,
        },
      }));
    }

    if (extension !== '.md' && extension !== '.txt') {
      throw new Error(`Unsupported document extension: ${extension}`);
    }

    return [
      {
        text: await readFile(path, 'utf8'),
        metadata: {
          document: basename(path),
          sourcePath: path,
        },
      },
    ];
  }
}
