import type { Document } from '@langchain/core/documents';

export type VectorStoreFilter = Record<
  string,
  string | number | boolean
>;

export interface VectorStorePort {
  addDocuments(
    documents: Document[],
    options?: { ids?: string[] },
  ): Promise<unknown>;
  similaritySearch(
    query: string,
    k: number,
    filter?: VectorStoreFilter,
  ): Promise<Document[]>;
}
