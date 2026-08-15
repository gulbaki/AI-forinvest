import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { resolveDocumentPaths } from './document-paths.js';

describe('resolveDocumentPaths', () => {
  it('finds supported documents recursively and ignores other files', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'financial-docs-'));
    const nested = join(directory, 'nested');
    await mkdir(nested);
    await Promise.all([
      writeFile(join(directory, 'AAPL.pdf'), ''),
      writeFile(join(directory, 'MSFT.docx'), ''),
      writeFile(join(nested, 'MSFT.md'), ''),
      writeFile(join(directory, 'notes.txt'), ''),
      writeFile(join(directory, 'ignore.csv'), ''),
    ]);

    await expect(resolveDocumentPaths(directory)).resolves.toEqual([
      join(directory, 'AAPL.pdf'),
      join(directory, 'MSFT.docx'),
      join(nested, 'MSFT.md'),
      join(directory, 'notes.txt'),
    ]);
  });
});
