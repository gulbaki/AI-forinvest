import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Document } from '@langchain/core/documents';

import {
  LocalDocumentLoader,
  type FileLoaderFactory,
} from './local-document-loader.js';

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
    const loader = new LocalDocumentLoader();

    const pages = await loader.load(path);

    expect(pages).toEqual([
      new Document({
        pageContent: '# Technology trends',
        metadata: {
          document: 'industry-report.md',
          sourcePath: path,
        },
      }),
    ]);
  });

  it('flattens PDF loader metadata to citable page fields', async () => {
    const path = join(directory, 'aapl-2023-10k.pdf');
    const loadedPaths: string[] = [];
    const pdfLoader: FileLoaderFactory = (pdfPath) => ({
      load: () => {
        loadedPaths.push(pdfPath);
        return Promise.resolve([
          new Document({
            pageContent: 'first page',
            metadata: {
              source: pdfPath,
              pdf: { totalPages: 2, info: { Title: '10-K' } },
              loc: { pageNumber: 1 },
            },
          }),
          new Document({
            pageContent: 'second page',
            metadata: {
              source: pdfPath,
              pdf: { totalPages: 2, info: { Title: '10-K' } },
              loc: { pageNumber: 2 },
            },
          }),
        ]);
      },
    });
    const loader = new LocalDocumentLoader(pdfLoader);

    const pages = await loader.load(path);

    expect(loadedPaths).toEqual([path]);
    expect(pages.map((page) => page.metadata)).toEqual([
      { document: 'aapl-2023-10k.pdf', sourcePath: path, page: 1 },
      { document: 'aapl-2023-10k.pdf', sourcePath: path, page: 2 },
    ]);
  });

  it('loads a DOCX document without page metadata', async () => {
    const path = join(directory, 'msft-2023-annual-report.docx');
    const docxLoader: FileLoaderFactory = () => ({
      load: () =>
        Promise.resolve([
          new Document({
            pageContent: 'Dear shareholders',
            metadata: { source: path },
          }),
        ]),
    });
    const loader = new LocalDocumentLoader(undefined, docxLoader);

    const pages = await loader.load(path);

    expect(pages).toEqual([
      new Document({
        pageContent: 'Dear shareholders',
        metadata: {
          document: 'msft-2023-annual-report.docx',
          sourcePath: path,
        },
      }),
    ]);
  });

  it('rejects unsupported extensions', async () => {
    const loader = new LocalDocumentLoader();

    await expect(loader.load(join(directory, 'data.csv'))).rejects.toThrow(
      'Unsupported document extension: .csv',
    );
  });
});
