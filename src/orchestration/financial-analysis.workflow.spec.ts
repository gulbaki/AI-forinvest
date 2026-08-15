import type { AgentResult } from '../analysis/agent-result.js';
import { PortfolioAgent } from '../portfolio/portfolio-agent.js';
import { PortfolioOptimizer } from '../portfolio/portfolio-optimizer.js';
import { FinancialAnalysisWorkflow } from './financial-analysis.workflow.js';
import { GroundedAnalysisError } from './grounded-analysis.error.js';
import type {
  SupervisorDecision,
  SupervisorRouterPort,
} from './supervisor-router.js';

const emptyResult: AgentResult = { summary: '', sources: [], warnings: [] };

function routerOf(decision: SupervisorDecision): SupervisorRouterPort {
  return { route: jest.fn().mockResolvedValue(decision) };
}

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
      router: routerOf({
        runMarket: true,
        runRag: true,
        runNews: false,
        period: '5y',
        rationale: ['market history and filings'],
      }),
      marketAgent: { run: marketRun },
      ragAgent: { run: ragRun },
      newsAgent: { run: newsRun },
      portfolioAgent: { run: jest.fn() },
      synthesisAgent: { run: synthesisRun },
    });

    const result = await workflow.analyze({
      query: "How has AAPL's financial performance been over the last 5 years?",
      tickers: ['AAPL'],
    });

    expect(marketRun).toHaveBeenCalledWith({ tickers: ['AAPL'], period: '5y' });
    expect(ragRun).toHaveBeenCalledWith({
      query: "How has AAPL's financial performance been over the last 5 years?",
      tickers: ['AAPL'],
    });
    expect(newsRun).not.toHaveBeenCalled();
    expect(result.status).toBe('completed');
    expect(result.answer).toBe('Grounded answer.');
    expect(result.sources).toHaveLength(2);
  });

  it('returns a partial result when a specialist agent fails', async () => {
    const workflow = new FinancialAnalysisWorkflow({
      router: routerOf({
        runMarket: true,
        runRag: true,
        runNews: false,
        period: '1y',
        rationale: ['market and document evidence'],
      }),
      marketAgent: {
        run: jest.fn().mockRejectedValue(new Error('Yahoo unavailable')),
      },
      ragAgent: {
        run: jest.fn().mockResolvedValue({
          summary: 'document evidence',
          sources: [
            { id: 'document-source', kind: 'document', title: 'Report' },
          ],
          warnings: [],
        }),
      },
      newsAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      portfolioAgent: { run: jest.fn() },
      synthesisAgent: {
        run: jest.fn().mockResolvedValue({
          answer: 'Partial answer.',
          citations: [],
          warnings: [],
        }),
      },
    });

    const result = await workflow.analyze({
      query: 'Analyze financial performance',
      tickers: ['AAPL'],
    });

    expect(result.status).toBe('partial');
    expect(result.warnings).toContain('market agent failed: Yahoo unavailable');
  });

  it('fails the analysis when no specialist produced citable evidence', async () => {
    const synthesisRun = jest.fn();
    const workflow = new FinancialAnalysisWorkflow({
      router: routerOf({
        runMarket: true,
        runRag: true,
        runNews: true,
        period: '1y',
        rationale: ['broad query'],
      }),
      marketAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      ragAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      newsAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      portfolioAgent: { run: jest.fn() },
      synthesisAgent: { run: synthesisRun },
    });

    await expect(
      workflow.analyze({ query: 'What happened?', tickers: [] }),
    ).rejects.toBeInstanceOf(GroundedAnalysisError);
    expect(synthesisRun).not.toHaveBeenCalled();
  });

  it('falls back to every specialist when the router fails', async () => {
    const marketRun = jest.fn().mockResolvedValue({
      summary: 'market evidence',
      sources: [
        { id: 'market-source', kind: 'market', title: 'Yahoo Finance' },
      ],
      warnings: [],
    });
    const ragRun = jest.fn().mockResolvedValue(emptyResult);
    const newsRun = jest.fn().mockResolvedValue(emptyResult);
    const workflow = new FinancialAnalysisWorkflow({
      router: {
        route: jest.fn().mockRejectedValue(new Error('Gemini rate limited')),
      },
      marketAgent: { run: marketRun },
      ragAgent: { run: ragRun },
      newsAgent: { run: newsRun },
      portfolioAgent: { run: jest.fn() },
      synthesisAgent: {
        run: jest.fn().mockResolvedValue({
          answer: 'Best-effort answer.',
          citations: [],
          warnings: [],
        }),
      },
    });

    const result = await workflow.analyze({
      query: 'What happened to AAPL?',
      tickers: ['AAPL'],
    });

    expect(marketRun).toHaveBeenCalledTimes(1);
    expect(ragRun).toHaveBeenCalledTimes(1);
    expect(newsRun).toHaveBeenCalledTimes(1);
    expect(result.decision.rationale).toContain(
      'router-fallback: running every specialist',
    );
    expect(result.warnings).toContain(
      'supervisor router failed: Gemini rate limited; running every specialist',
    );
  });

  it('runs the deterministic Portfolio Agent inside the graph', async () => {
    const marketResult: AgentResult = {
      summary: JSON.stringify({
        period: '1y',
        tickers: [
          {
            ticker: 'MSFT',
            observations: 252,
            endClose: 500,
            totalReturnPercent: 8,
            currentPrice: 500,
            dividendYield: 0.008,
            sector: 'technology',
            beta: 0.9,
          },
        ],
      }),
      sources: [
        { id: 'market-source', kind: 'market', title: 'Yahoo Finance MSFT' },
      ],
      warnings: [],
    };
    const workflow = new FinancialAnalysisWorkflow({
      router: routerOf({
        runMarket: true,
        runRag: false,
        runNews: false,
        period: '1y',
        rationale: ['portfolio optimization needs market data'],
      }),
      marketAgent: { run: jest.fn().mockResolvedValue(marketResult) },
      ragAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      newsAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      portfolioAgent: new PortfolioAgent(new PortfolioOptimizer()),
      synthesisAgent: {
        run: jest.fn().mockResolvedValue({
          answer: 'No feasible allocation.',
          citations: [],
          warnings: [],
        }),
      },
    });

    const result = await workflow.analyze({
      query: 'Optimize this portfolio',
      tickers: ['MSFT'],
      portfolio: {
        holdings: [{ ticker: 'MSFT', shares: 50 }],
        constraints: {
          maxRisk: 'medium',
          minDividendYield: 2,
          sector: 'technology',
        },
      },
    });

    expect(result.portfolioRecommendation?.status).toBe('infeasible');
    expect(result.agentResults.portfolio?.warnings).toHaveLength(1);
  });

  it('always fetches market evidence when a portfolio is supplied', async () => {
    const marketRun = jest.fn().mockResolvedValue({
      summary: 'market evidence',
      sources: [
        { id: 'market-source', kind: 'market', title: 'Yahoo Finance' },
      ],
      warnings: [],
    });
    const portfolioRun = jest.fn().mockReturnValue({
      recommendation: {
        status: 'infeasible',
        candidate: {
          weights: { AAPL: 100 },
          expectedReturnPercent: 1,
          dividendYieldPercent: 0.35,
          weightedBeta: 1,
        },
        violations: [],
        currentWeights: { AAPL: 100 },
      },
      result: {
        summary: 'portfolio evidence',
        sources: [
          { id: 'portfolio', kind: 'market', title: 'Portfolio optimization' },
        ],
        warnings: [],
      },
    });
    const workflow = new FinancialAnalysisWorkflow({
      router: routerOf({
        runMarket: false,
        runRag: false,
        runNews: true,
        period: '1y',
        rationale: ['latest portfolio news'],
      }),
      marketAgent: { run: marketRun },
      ragAgent: { run: jest.fn().mockResolvedValue(emptyResult) },
      newsAgent: {
        run: jest.fn().mockResolvedValue({
          summary: 'news evidence',
          sources: [{ id: 'news-source', kind: 'news', title: 'Latest news' }],
          warnings: [],
        }),
      },
      portfolioAgent: { run: portfolioRun },
      synthesisAgent: {
        run: jest.fn().mockResolvedValue({
          answer: 'Portfolio news.',
          citations: ['news-source'],
          warnings: [],
        }),
      },
    });

    const result = await workflow.analyze({
      query: 'What do the latest news say about the portfolio?',
      tickers: ['AAPL'],
      portfolio: {
        holdings: [{ ticker: 'AAPL', shares: 100 }],
        constraints: {
          maxRisk: 'medium',
          minDividendYield: 2,
          sector: 'technology',
        },
      },
    });

    expect(marketRun).toHaveBeenCalledWith({ tickers: ['AAPL'], period: '1y' });
    expect(portfolioRun).toHaveBeenCalledTimes(1);
    expect(result.decision.runMarket).toBe(true);
  });

  it('answers with guidance when the router selects no specialists', async () => {
    const marketRun = jest.fn();
    const ragRun = jest.fn();
    const newsRun = jest.fn();
    const synthesisRun = jest.fn();
    const workflow = new FinancialAnalysisWorkflow({
      router: routerOf({
        runMarket: false,
        runRag: false,
        runNews: false,
        period: '1y',
        rationale: ['query does not need financial analysis'],
      }),
      marketAgent: { run: marketRun },
      ragAgent: { run: ragRun },
      newsAgent: { run: newsRun },
      portfolioAgent: { run: jest.fn() },
      synthesisAgent: { run: synthesisRun },
    });

    const result = await workflow.analyze({
      query: 'Hello, how are you?',
      tickers: [],
    });

    expect(marketRun).not.toHaveBeenCalled();
    expect(ragRun).not.toHaveBeenCalled();
    expect(newsRun).not.toHaveBeenCalled();
    expect(synthesisRun).not.toHaveBeenCalled();
    expect(result.status).toBe('partial');
    expect(result.answer).toContain('contact support');
    expect(result.sources).toEqual([]);
    expect(result.warnings).toContain(
      'No specialist agents were selected for this query.',
    );
  });
});
