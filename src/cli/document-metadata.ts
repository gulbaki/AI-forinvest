import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { z } from 'zod';

import type { FinancialDocumentMetadata } from '../rag/document-ingestion.service.js';

const DocumentMetadataSchema = z
  .object({
    ticker: z.string().regex(/^[A-Z][A-Z0-9.-]{0,9}$/u).optional(),
    company: z.string().min(1),
    year: z.number().int().min(1900).max(2100),
    documentType: z.string().min(1),
  })
  .strict();

const DocumentMetadataManifestSchema = z.record(
  z.string().min(1),
  DocumentMetadataSchema,
);

export type DocumentMetadataManifest = Record<
  string,
  FinancialDocumentMetadata
>;

export function parseDocumentMetadataManifest(
  input: unknown,
): DocumentMetadataManifest {
  return DocumentMetadataManifestSchema.parse(input);
}

export async function loadDocumentMetadataManifest(
  documentPath: string,
): Promise<DocumentMetadataManifest> {
  const details = await stat(documentPath);
  const directory = details.isDirectory() ? documentPath : dirname(documentPath);
  const manifestPath = join(directory, 'metadata.json');

  try {
    const contents = await readFile(manifestPath, 'utf8');
    return parseDocumentMetadataManifest(JSON.parse(contents) as unknown);
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return {};
    }
    throw error;
  }
}
