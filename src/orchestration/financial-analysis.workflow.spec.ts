import type { AgentResult } from '../analysis/agent-result.js';
import { FinancialAnalysisWorkflow } from './financial-analysis.workflow.js';
import { SupervisorRouter } from './supervisor-router.js';

const emptyResult: AgentResult = { summary: '', sources: [], warnings: [] };

describe('FinancialAnalysisWorkflow', () => {
  it('orchestrates the five-year case through LangGraph', async () => {
    const marketRun = jest.fn().mockResolvedValue({
      summary: 'market evidence',
      sources: [
        { id: 'market-source', kind: 'market', title: 'Yahoo Finance' },
      ],
      warnings: [],
    });
    const ragRun = jest.fn().mockResolvedValue({
      summary: 'document evidence',
      sources: [
        { id: 'document-source', kind: 'document', title: 'AAPL 10-K' },
      ],
      warnings: [],
    });
    const newsRun = jest.fn().mockResolvedValue(emptyResult);
    const synthesisRun = jest.fn().mockResolvedValue({
      answer: 'Grounded answer.',
      citations: ['market-source', 'document-source'],
      warnings: [],
    });
    const workflow = new FinancialAnalysisWorkflow({
      router: new SupervisorRouter(),
      marketAgent: { run: marketRun },
      ragAgent: { run: ragRun },
      newsAgent: { run: newsRun },
      synthesisAgent: { run: synthesisRun },
    });

    const result = await workflow.analyze({
      query: "How has AAPL's financial performance been over the last 5 years?",
      tickers: ['AAPL'],
    });

    expect(marketRun).toHaveBeenCalledWith({ tickers: ['AAPL'], period: '5y' });
    expect(ragRun).toHaveBeenCalledWith({
      query: "How has AAPL's financial performance been over the last 5 years?",
    });
    expect(newsRun).not.toHaveBeenCalled();
    expect(result.status).toBe('completed');
    expect(result.answer).toBe('Grounded answer.');
    expect(result.sources).toHaveLength(2);
  });

  it('returns a partial result when a specialist agent fails', async () => {
    const workflow = new FinancialAnalysisWorkflow({
      router: new SupervisorRouter(),
      marketAgent: { run: jest.fn().mockRejectedValue(new Error('Yahoo unavailable')) },
      ragAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      newsAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      synthesisAgent: {
        run: jest.fn().mockResolvedValue({
          answer: 'Partial answer.',
          citations: [],
          warnings: [],
        }),
      },
    });

    const result = await workflow.analyze({
      query: 'Optimize this portfolio',
      tickers: ['AAPL'],
    });

    expect(result.status).toBe('partial');
    expect(result.warnings).toContain('market agent failed: Yahoo unavailable');
  });
});
