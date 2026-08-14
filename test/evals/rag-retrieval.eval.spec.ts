import { basename } from 'node:path';

import {
  ChromaVectorStore,
  type ChromaClientPort,
  type ChromaCollection,
} from '../../src/rag/chroma-vector-store.js';
import { DocumentIngestionService } from '../../src/rag/document-ingestion.service.js';
import type { EmbeddingPort } from '../../src/rag/embedding.port.js';
import {
  LocalDocumentLoader,
  type PdfTextExtractor,
} from '../../src/rag/local-document-loader.js';
import { RetrieverService } from '../../src/rag/retriever.service.js';

type Metadata = Record<string, string | number>;

const fixtureDocuments: Record<string, string> = {
  'AAPL 10-K (2023).pdf':
    'AAPL Apple financial results: revenue, profitability, cash flow and five-year financial performance.',
  'MSFT Annual Report (2023).pdf':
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

class InMemoryChromaCollection implements ChromaCollection {
  private rows: Array<{
    id: string;
    embedding: number[];
    metadata: Metadata;
    document: string;
  }> = [];

  upsert(args: {
    ids: string[];
    embeddings: number[][];
    metadatas: Metadata[];
    documents: string[];
  }): Promise<void> {
    const rowsById = new Map(this.rows.map((row) => [row.id, row]));
    args.ids.forEach((id, index) => {
      rowsById.set(id, {
        id,
        embedding: args.embeddings[index] ?? [],
        metadata: args.metadatas[index] ?? {},
        document: args.documents[index] ?? '',
      });
    });
    this.rows = [...rowsById.values()];
    return Promise.resolve();
  }

  query(args: { queryEmbeddings: number[][]; nResults: number }): Promise<{
    ids: string[][];
    documents: (string | null)[][];
    metadatas: (Metadata | null)[][];
    distances: (number | null)[][];
  }> {
    const query = args.queryEmbeddings[0] ?? [];
    const matches = this.rows
      .map((row) => ({
        ...row,
        distance: row.embedding.reduce(
          (sum, value, index) => sum + (value - (query[index] ?? 0)) ** 2,
          0,
        ),
      }))
      .sort((left, right) => left.distance - right.distance)
      .slice(0, args.nResults);

    return Promise.resolve({
      ids: [matches.map((match) => match.id)],
      documents: [matches.map((match) => match.document)],
      metadatas: [matches.map((match) => match.metadata)],
      distances: [matches.map((match) => match.distance)],
    });
  }
}

describe('RAG retrieval evaluation', () => {
  let retriever: RetrieverService;

  beforeAll(async () => {
    const extractor: PdfTextExtractor = {
      extractPages: jest.fn((path: string) =>
        Promise.resolve([fixtureDocuments[basename(path)] ?? '']),
      ),
    };
    const collection = new InMemoryChromaCollection();
    const client: ChromaClientPort = {
      getOrCreateCollection: jest.fn(() => Promise.resolve(collection)),
    };
    const vectorStore = new ChromaVectorStore(
      client,
      new DeterministicEmbeddings(),
      'rag-evaluation',
    );
    const ingestion = new DocumentIngestionService(
      new LocalDocumentLoader(extractor),
      vectorStore,
      { chunkSize: 5_000, overlap: 0 },
    );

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
    ["What are MSFT's risk factors?", 'MSFT Annual Report (2023).pdf'],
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

      expect(results.map((result) => result.metadata.document)).toContain(
        expectedDocument,
      );
    },
  );
});
