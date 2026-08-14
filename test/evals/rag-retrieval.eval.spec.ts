import { RetrieverService } from '../../src/rag/retriever.service.js';
import type {
  VectorDocument,
  VectorSearchResult,
  VectorStorePort,
} from '../../src/rag/vector-store.port.js';

const documents: VectorDocument[] = [
  {
    id: 'aapl-10k',
    text: 'AAPL Apple revenue profitability cash flow financial performance.',
    metadata: { document: 'AAPL 10-K (2023).pdf' },
  },
  {
    id: 'msft-report',
    text: 'MSFT Microsoft annual report risk factors cybersecurity competition.',
    metadata: { document: 'MSFT Annual Report (2023).pdf' },
  },
  {
    id: 'industry-report',
    text: 'Technology tech sector trends industry market news artificial intelligence.',
    metadata: { document: 'Industry Analysis Report.pdf' },
  },
  {
    id: 'history-report',
    text: 'Historical five year 5 years performance portfolio optimization allocation.',
    metadata: { document: 'Historical Performance Analysis.pdf' },
  },
];

class EvaluationVectorStore implements VectorStorePort {
  async addDocuments(): Promise<void> {}

  search(query: string, limit: number): Promise<VectorSearchResult[]> {
    const terms = new Set(query.toLowerCase().match(/[a-z0-9]+/g) ?? []);

    const results = documents
      .map((document) => {
        const documentTerms = new Set(
          document.text.toLowerCase().match(/[a-z0-9]+/g) ?? [],
        );
        const matches = [...terms].filter((term) => documentTerms.has(term));
        return { ...document, score: matches.length };
      })
      .sort((left, right) => right.score - left.score)
      .slice(0, limit);

    return Promise.resolve(results);
  }
}

describe('RAG retrieval evaluation', () => {
  const retriever = new RetrieverService(new EvaluationVectorStore(), 2);

  it.each([
    [
      "How has AAPL's financial performance been over the last 5 years?",
      'AAPL 10-K (2023).pdf',
    ],
    ["What are MSFT's risk factors?", 'MSFT Annual Report (2023).pdf'],
    ['What trends are being seen in the Tech sector?', 'Industry Analysis Report.pdf'],
    ['Optimize this portfolio', 'Historical Performance Analysis.pdf'],
    [
      'What do the latest news say about the technology portfolio?',
      'Industry Analysis Report.pdf',
    ],
  ])('retrieves the expected document for %s', async (query, expectedDocument) => {
    const results = await retriever.retrieve(query);

    expect(results.map((result) => result.metadata.document)).toContain(
      expectedDocument,
    );
  });
});
