import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  LocalDocumentLoader,
  type PdfTextExtractor,
} from './local-document-loader.js';

class FakePdfTextExtractor implements PdfTextExtractor {
  readonly paths: string[] = [];

  extractPages(path: string): Promise<string[]> {
    this.paths.push(path);
    return Promise.resolve(['first page', 'second page']);
  }
}

describe('LocalDocumentLoader', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'financial-rag-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('loads a Markdown document as one text page', async () => {
    const path = join(directory, 'industry-report.md');
    await writeFile(path, '# Technology trends', 'utf8');
    const loader = new LocalDocumentLoader(new FakePdfTextExtractor());

    const pages = await loader.load(path);

    expect(pages).toEqual([
      {
        text: '# Technology trends',
        metadata: {
          document: 'industry-report.md',
          sourcePath: path,
        },
      },
    ]);
  });

  it('preserves page numbers returned by the PDF extractor', async () => {
    const path = join(directory, 'aapl-2023-10k.pdf');
    const extractor = new FakePdfTextExtractor();
    const loader = new LocalDocumentLoader(extractor);

    const pages = await loader.load(path);

    expect(extractor.paths).toEqual([path]);
    expect(pages.map((page) => page.metadata.page)).toEqual([1, 2]);
  });
});
