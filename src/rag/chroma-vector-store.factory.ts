import { Chroma } from '@langchain/community/vectorstores/chroma';

import type { EmbeddingPort } from './embedding.port.js';

export interface ChromaEnvironment {
  CHROMA_URL: string;
}

export function createChromaVectorStore(
  environment: ChromaEnvironment,
  embeddings: EmbeddingPort,
  collectionName = 'financial-reports',
): Chroma {
  return new Chroma(embeddings, {
    url: environment.CHROMA_URL,
    collectionName,
  });
}
