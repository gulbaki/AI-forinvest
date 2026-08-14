import type { EmbeddingPort } from './embedding.port.js';
import type {
  VectorDocument,
  VectorSearchResult,
  VectorStorePort,
} from './vector-store.port.js';

type VectorMetadata = Record<string, string | number>;

export interface ChromaCollection {
  upsert(args: {
    ids: string[];
    embeddings: number[][];
    metadatas: VectorMetadata[];
    documents: string[];
  }): Promise<void>;
  query(args: {
    queryEmbeddings: number[][];
    nResults: number;
    include: Array<'documents' | 'metadatas' | 'distances'>;
  }): Promise<{
    ids: string[][];
    documents: (string | null)[][];
    metadatas: (VectorMetadata | null)[][];
    distances: (number | null)[][];
  }>;
}

export interface ChromaClientPort {
  getOrCreateCollection(args: {
    name: string;
    embeddingFunction: null;
  }): Promise<ChromaCollection>;
}

export class ChromaVectorStore implements VectorStorePort {
  private collectionPromise?: Promise<ChromaCollection>;

  constructor(
    private readonly client: ChromaClientPort,
    private readonly embeddings: EmbeddingPort,
    private readonly collectionName: string,
  ) {}

  async addDocuments(documents: VectorDocument[]): Promise<void> {
    if (documents.length === 0) {
      return;
    }

    const collection = await this.collection();
    const vectors = await this.embeddings.embedDocuments(
      documents.map((document) => document.text),
    );

    await collection.upsert({
      ids: documents.map((document) => document.id),
      documents: documents.map((document) => document.text),
      metadatas: documents.map((document) => document.metadata),
      embeddings: vectors,
    });
  }

  async search(query: string, limit: number): Promise<VectorSearchResult[]> {
    const collection = await this.collection();
    const queryEmbedding = await this.embeddings.embedQuery(query);
    const result = await collection.query({
      queryEmbeddings: [queryEmbedding],
      nResults: limit,
      include: ['documents', 'metadatas', 'distances'],
    });

    const ids = result.ids[0] ?? [];
    return ids.flatMap((id, index) => {
      const text = result.documents[0]?.[index];
      const metadata = result.metadatas[0]?.[index];
      const distance = result.distances[0]?.[index];

      if (text === null || text === undefined) {
        return [];
      }

      return [
        {
          id,
          text,
          metadata: metadata ?? {},
          score:
            distance === null || distance === undefined
              ? 0
              : 1 / (1 + distance),
        },
      ];
    });
  }

  private collection(): Promise<ChromaCollection> {
    this.collectionPromise ??= this.client.getOrCreateCollection({
      name: this.collectionName,
      embeddingFunction: null,
    });

    return this.collectionPromise;
  }
}
