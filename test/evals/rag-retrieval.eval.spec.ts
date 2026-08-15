import { basename } from 'node:path';

import { Document } from '@langchain/core/documents';

import { DocumentIngestionService } from '../../src/rag/document-ingestion.service.js';
import type { EmbeddingPort } from '../../src/rag/embedding.port.js';
import type { DocumentLoaderPort } from '../../src/rag/local-document-loader.js';
import { RetrieverService } from '../../src/rag/retriever.service.js';
import type { VectorStorePort } from '../../src/rag/vector-store.port.js';

const fixtureDocuments: Record<string, string> = {
  'AAPL 10-K (2023).pdf':
    'AAPL Apple financial results: revenue, profitability, cash flow and five-year financial performance.',
  'MSFT Annual Report (2023).docx':
    'MSFT Microsoft annual report risk factors include cybersecurity, competition and regulatory exposure.',
  'Industry Analysis Report.pdf':
    'Technology and tech sector trends, industry outlook, current market news and artificial intelligence adoption.',
  'Historical Performance Analysis.pdf':
    'Portfolio optimization, allocation and historical performance analysis for constructing a balanced portfolio.',
};

const conceptTerms = [
  [
    'aapl',
    'apple',
    'financial',
    'revenue',
    'profitability',
    'cash',
    'five-year',
  ],
  ['msft', 'microsoft', 'risk', 'cybersecurity', 'competition', 'regulatory'],
  [
    'technology',
    'tech',
    'sector',
    'trends',
    'industry',
    'outlook',
    'intelligence',
  ],
  [
    'optimize',
    'optimization',
    'portfolio',
    'allocation',
    'historical',
    'performance',
  ],
  ['latest', 'current', 'news', 'market'],
];

function embed(text: string): number[] {
  const words = text.toLowerCase().match(/[a-z]+(?:-[a-z]+)?/g) ?? [];
  const vector = conceptTerms.map((terms) =>
    words.reduce((count, word) => count + Number(terms.includes(word)), 0),
  );
  const magnitude = Math.sqrt(
    vector.reduce((sum, value) => sum + value ** 2, 0),
  );

  return magnitude === 0 ? vector : vector.map((value) => value / magnitude);
}

class DeterministicEmbeddings implements EmbeddingPort {
  embedDocuments(texts: string[]): Promise<number[][]> {
    return Promise.resolve(texts.map(embed));
  }

  embedQuery(text: string): Promise<number[]> {
    return Promise.resolve(embed(text));
  }
}

class InMemoryVectorStore implements VectorStorePort {
  private rows: Array<{ document: Document; embedding: number[] }> = [];

  constructor(private readonly embeddings: EmbeddingPort) {}

  async addDocuments(documents: Document[]): Promise<void> {
    const embeddings = await this.embeddings.embedDocuments(
      documents.map((document) => document.pageContent),
    );
    documents.forEach((document, index) => {
      this.rows.push({ document, embedding: embeddings[index] ?? [] });
    });
  }

  async similaritySearch(query: string, k: number): Promise<Document[]> {
    const queryEmbedding = await this.embeddings.embedQuery(query);

    return this.rows
      .map((row) => ({
        document: row.document,
        distance: row.embedding.reduce(
          (sum, value, index) => sum + (value - (queryEmbedding[index] ?? 0)) ** 2,
          0,
        ),
      }))
      .sort((left, right) => left.distance - right.distance)
      .slice(0, k)
      .map((row) => row.document);
  }
}

describe('RAG retrieval evaluation', () => {
  let retriever: RetrieverService;

  beforeAll(async () => {
    const loader: DocumentLoaderPort = {
      load: (path: string) =>
        Promise.resolve([
          new Document({
            pageContent: fixtureDocuments[basename(path)] ?? '',
            metadata: {
              document: basename(path),
              sourcePath: path,
              page: 1,
            },
          }),
        ]),
    };
    const vectorStore = new InMemoryVectorStore(new DeterministicEmbeddings());
    const ingestion = new DocumentIngestionService(loader, vectorStore, {
      chunkSize: 5_000,
      chunkOverlap: 0,
    });

    for (const document of Object.keys(fixtureDocuments)) {
      await ingestion.ingest(`/fixtures/${document}`);
    }

    retriever = new RetrieverService(vectorStore, 2);
  });

  it.each([
    [
      "How has AAPL's financial performance been over the last 5 years?",
      'AAPL 10-K (2023).pdf',
    ],
    ["What are MSFT's risk factors?", 'MSFT Annual Report (2023).docx'],
    [
      'What trends are being seen in the Tech sector?',
      'Industry Analysis Report.pdf',
    ],
    ['Optimize this portfolio', 'Historical Performance Analysis.pdf'],
    [
      'What do the latest news say about the technology portfolio?',
      'Industry Analysis Report.pdf',
    ],
  ])(
    'retrieves the expected document for %s',
    async (query, expectedDocument) => {
      const results = await retriever.retrieve(query);

      expect(
        results.map(
          (result) =>
            (result.metadata as Record<string, unknown>)['document'],
        ),
      ).toContain(expectedDocument);
    },
  );
});
