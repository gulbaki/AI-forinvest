import type { Document } from '@langchain/core/documents';

import type { VectorStorePort } from './vector-store.port.js';
import type { VectorStoreFilter } from './vector-store.port.js';

export class RetrieverService {
  constructor(
    private readonly vectorStore: VectorStorePort,
    private readonly resultLimit = 5,
  ) {}

  retrieve(query: string, filter?: VectorStoreFilter): Promise<Document[]> {
    return this.vectorStore.similaritySearch(query, this.resultLimit, filter);
  }
}
