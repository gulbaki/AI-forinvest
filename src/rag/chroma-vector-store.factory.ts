import {
  ChromaClient,
  type Collection,
  type Metadata,
} from 'chromadb';

import {
  ChromaVectorStore,
  type ChromaClientPort,
  type ChromaCollection,
} from './chroma-vector-store.js';
import type { EmbeddingPort } from './embedding.port.js';

export interface ChromaEnvironment {
  CHROMA_URL: string;
}

export interface ChromaClientConfig {
  host: string;
  port: number;
  ssl: boolean;
}

export type ChromaClientFactory = (
  config: ChromaClientConfig,
) => ChromaClientPort;

function toVectorMetadata(
  metadata: Metadata | null,
): Record<string, string | number> | null {
  if (metadata === null) {
    return null;
  }

  return Object.fromEntries(
    Object.entries(metadata).filter(
      (entry): entry is [string, string | number] =>
        typeof entry[1] === 'string' || typeof entry[1] === 'number',
    ),
  );
}

function adaptCollection(collection: Collection): ChromaCollection {
  return {
    upsert: (args) => collection.upsert(args),
    query: async (args) => {
      const result = await collection.query({
        ...args,
        include: args.include,
      });

      return {
        ids: result.ids,
        documents: result.documents,
        distances: result.distances,
        metadatas: result.metadatas.map((row) =>
          row.map(toVectorMetadata),
        ),
      };
    },
  };
}

const createChromaClient: ChromaClientFactory = (config) => {
  const client = new ChromaClient(config);

  return {
    getOrCreateCollection: async (args) =>
      adaptCollection(await client.getOrCreateCollection(args)),
  };
};

export function createChromaVectorStore(
  environment: ChromaEnvironment,
  embeddings: EmbeddingPort,
  clientFactory: ChromaClientFactory = createChromaClient,
  collectionName = 'financial-reports',
): ChromaVectorStore {
  const url = new URL(environment.CHROMA_URL);

  if (url.pathname !== '/') {
    throw new Error('CHROMA_URL must not contain a path');
  }

  const ssl = url.protocol === 'https:';
  if (!ssl && url.protocol !== 'http:') {
    throw new Error('CHROMA_URL must use http or https');
  }

  const port = url.port === '' ? (ssl ? 443 : 80) : Number(url.port);
  const client = clientFactory({ host: url.hostname, port, ssl });

  return new ChromaVectorStore(client, embeddings, collectionName);
}
