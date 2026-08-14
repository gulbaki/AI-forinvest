export interface ChunkTextOptions {
  chunkSize: number;
  overlap: number;
}

export function chunkText(
  text: string,
  options: ChunkTextOptions,
): string[] {
  if (options.overlap >= options.chunkSize) {
    throw new Error('overlap must be smaller than chunkSize');
  }

  if (text.length === 0) {
    return [];
  }

  const chunks: string[] = [];
  const step = options.chunkSize - options.overlap;

  for (let start = 0; start < text.length; start += step) {
    chunks.push(text.slice(start, start + options.chunkSize));
    if (start + options.chunkSize >= text.length) {
      break;
    }
  }

  return chunks;
}
