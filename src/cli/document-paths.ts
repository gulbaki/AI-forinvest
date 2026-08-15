import { readdir, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

const supportedExtensions = new Set(['.pdf', '.docx', '.md', '.txt']);

function isSupported(path: string): boolean {
  return supportedExtensions.has(extname(path).toLowerCase());
}

async function collectDirectory(path: string): Promise<string[]> {
  const entries = await readdir(path, { withFileTypes: true });
  const collected = await Promise.all(
    entries.map(async (entry): Promise<string[]> => {
      const entryPath = join(path, entry.name);
      if (entry.isDirectory()) {
        return collectDirectory(entryPath);
      }
      return entry.isFile() && isSupported(entryPath) ? [entryPath] : [];
    }),
  );

  return collected.flat();
}

export async function resolveDocumentPaths(path: string): Promise<string[]> {
  const details = await stat(path);
  if (details.isFile()) {
    if (!isSupported(path)) {
      throw new Error('Document must be a PDF, DOCX, Markdown, or text file');
    }
    return [path];
  }
  if (!details.isDirectory()) {
    throw new Error('Document path must be a file or directory');
  }

  return (await collectDirectory(path)).sort();
}
