import type {
  VectorSearchResult,
  VectorStorePort,
} from './vector-store.port.js';

export class RetrieverService {
  constructor(
    private readonly vectorStore: VectorStorePort,
    private readonly resultLimit = 5,
  ) {}

  retrieve(query: string): Promise<VectorSearchResult[]> {
    return this.vectorStore.search(query, this.resultLimit);
  }
}
