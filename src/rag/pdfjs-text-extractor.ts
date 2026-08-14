import { readFile } from 'node:fs/promises';

interface PdfPage {
  getTextContent(): Promise<{ items: unknown[] }>;
}

interface PdfDocument {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPage>;
}

export type PdfDocumentFactory = (data: Uint8Array) => Promise<PdfDocument>;

const defaultPdfDocumentFactory: PdfDocumentFactory = async (data) => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await getDocument({ data }).promise;

  return {
    numPages: document.numPages,
    getPage: async (pageNumber) => {
      const page = await document.getPage(pageNumber);

      return {
        getTextContent: async () => {
          const content = await page.getTextContent();
          return { items: content.items };
        },
      };
    },
  };
};

function isTextItem(item: unknown): item is { str: string } {
  if (typeof item !== 'object' || item === null || !('str' in item)) {
    return false;
  }

  return typeof (item as { str?: unknown }).str === 'string';
}

export class PdfJsTextExtractor {
  constructor(
    private readonly createDocument: PdfDocumentFactory =
      defaultPdfDocumentFactory,
  ) {}

  async extractPages(path: string): Promise<string[]> {
    const file = await readFile(path);
    const document = await this.createDocument(new Uint8Array(file));
    const pages: string[] = [];

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .filter(isTextItem)
        .map((item) => item.str)
        .join(' ')
        .trim();

      pages.push(text);
    }

    return pages;
  }
}
