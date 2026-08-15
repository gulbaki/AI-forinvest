import { basename } from 'node:path';

import { EnvironmentSchema } from '../config/environment.js';
import { createChromaVectorStore } from '../rag/chroma-vector-store.factory.js';
import { DocumentIngestionService } from '../rag/document-ingestion.service.js';
import { createGeminiEmbeddingProvider } from '../rag/gemini-embedding-provider.js';
import { LocalDocumentLoader } from '../rag/local-document-loader.js';
import { loadDocumentMetadataManifest } from './document-metadata.js';
import { resolveDocumentPaths } from './document-paths.js';

const RagEnvironmentSchema = EnvironmentSchema.pick({
  GEMINI_API_KEY: true,
  GEMINI_EMBEDDING_MODEL: true,
  CHROMA_URL: true,
});

function readPathArgument(arguments_: string[]): string {
  const pathIndex = arguments_.indexOf('--path');
  const path = pathIndex === -1 ? undefined : arguments_[pathIndex + 1];

  if (path === undefined || path.trim() === '') {
    throw new Error('Usage: npm run ingest -- --path data/documents');
  }

  return path;
}

async function main(): Promise<void> {
  const path = readPathArgument(process.argv.slice(2));
  const environment = RagEnvironmentSchema.parse(process.env);
  const embeddings = createGeminiEmbeddingProvider(environment);
  const vectorStore = createChromaVectorStore(environment, embeddings);
  const ingestion = new DocumentIngestionService(
    new LocalDocumentLoader(),
    vectorStore,
  );
  const documents = await resolveDocumentPaths(path);
  const metadataByDocument = await loadDocumentMetadataManifest(path);

  if (documents.length === 0) {
    throw new Error(
      `No PDF, DOCX, Markdown, or text documents found in ${path}`,
    );
  }

  for (const document of documents) {
    const result = await ingestion.ingest(
      document,
      metadataByDocument[basename(document)],
    );
    console.log(JSON.stringify({ event: 'document_ingested', ...result }));
  }
}

main().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      event: 'document_ingestion_failed',
      error: error instanceof Error ? error.message : 'Unknown error',
    }),
  );
  process.exitCode = 1;
});
