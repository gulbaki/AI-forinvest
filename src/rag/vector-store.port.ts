export interface VectorDocument {
  id: string;
  text: string;
  metadata: Record<string, string | number>;
}

export interface VectorSearchResult extends VectorDocument {
  score: number;
}

export interface VectorStorePort {
  addDocuments(documents: VectorDocument[]): Promise<void>;
  search(query: string, limit: number): Promise<VectorSearchResult[]>;
}

