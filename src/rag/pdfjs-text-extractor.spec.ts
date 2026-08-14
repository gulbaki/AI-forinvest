import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  PdfJsTextExtractor,
  type PdfDocumentFactory,
} from './pdfjs-text-extractor.js';

describe('PdfJsTextExtractor', () => {
  it('extracts text separately for every PDF page', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'financial-pdf-'));
    const path = join(directory, 'report.pdf');
    await writeFile(path, new Uint8Array([1, 2, 3]));
    const factory: PdfDocumentFactory = () =>
      Promise.resolve({
        numPages: 2,
        getPage: (pageNumber) =>
          Promise.resolve({
            getTextContent: () =>
              Promise.resolve({
                items:
                  pageNumber === 1
                    ? [{ str: 'Revenue' }, { str: 'increased' }]
                    : [{ str: 'Risk' }, { str: 'factors' }],
              }),
          }),
      });
    const extractor = new PdfJsTextExtractor(factory);

    try {
      await expect(extractor.extractPages(path)).resolves.toEqual([
        'Revenue increased',
        'Risk factors',
      ]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
