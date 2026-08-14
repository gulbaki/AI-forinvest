export type SourceKind = 'market' | 'document' | 'news';

export interface SourceReference {
  id: string;
  kind: SourceKind;
  title: string;
  url?: string;
  document?: string;
  page?: number;
  excerpt?: string;
  observedAt?: string;
}

