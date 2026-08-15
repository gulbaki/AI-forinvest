import { Annotation, END, START, StateGraph } from '@langchain/langgraph';

import type { AgentResult } from '../analysis/agent-result.js';
import type { SourceReference } from '../analysis/source-reference.js';
import type { MarketAgentInput } from '../market/market-agent-input.js';
import type { NewsAgentInput } from '../news/news-agent.js';
import type {
  PortfolioAgentInput,
  PortfolioAgentOutput,
} from '../portfolio/portfolio-agent.js';
import type {
  PortfolioConstraints,
  PortfolioHolding,
  PortfolioOptimizationResult,
} from '../portfolio/portfolio-optimizer.js';
import type { RagAgentInput } from '../rag/rag-agent.js';
import type {
  SynthesisAgentInput,
  SynthesisAgentOutput,
} from '../synthesis/synthesis-agent.js';
import type {
  SupervisorDecision,
  SupervisorRouterPort,
} from './supervisor-router.js';
import { GroundedAnalysisError } from './grounded-analysis.error.js';

type SpecialistName = 'market' | 'rag' | 'news';
type AgentName = SpecialistName | 'portfolio';
type AgentResults = Partial<Record<AgentName, AgentResult>>;

export interface PortfolioRequest {
  holdings: PortfolioHolding[];
  constraints: PortfolioConstraints;
}

export interface FinancialAnalysisInput {
  query: string;
  tickers: string[];
  portfolio?: PortfolioRequest;
}

export interface FinancialAnalysisOutput {
  status: 'completed' | 'partial';
  answer: string;
  citations: string[];
  sources: SourceReference[];
  warnings: string[];
  decision: SupervisorDecision;
  agentResults: AgentResults;
  portfolioRecommendation?: PortfolioOptimizationResult;
}

interface MarketAgentPort {
  run(input: MarketAgentInput): Promise<AgentResult>;
}

interface RagAgentPort {
  run(input: RagAgentInput): Promise<AgentResult>;
}

interface NewsAgentPort {
  run(input: NewsAgentInput): Promise<AgentResult>;
}

interface SynthesisAgentPort {
  run(input: SynthesisAgentInput): Promise<SynthesisAgentOutput>;
}

interface PortfolioAgentPort {
  run(
    input: PortfolioAgentInput,
  ): PortfolioAgentOutput | Promise<PortfolioAgentOutput>;
}

export interface FinancialAnalysisDependencies {
  router: SupervisorRouterPort;
  marketAgent: MarketAgentPort;
  ragAgent: RagAgentPort;
  newsAgent: NewsAgentPort;
  portfolioAgent: PortfolioAgentPort;
  synthesisAgent: SynthesisAgentPort;
}

const WorkflowState = Annotation.Root({
  query: Annotation<string>(),
  tickers: Annotation<string[]>(),
  portfolioRequest: Annotation<PortfolioRequest | undefined>({
    reducer: (_current, update) => update,
    default: () => undefined,
  }),
  decision: Annotation<SupervisorDecision>(),
  agentResults: Annotation<AgentResults>({
    reducer: (current, update) => ({ ...current, ...update }),
    default: () => ({}),
  }),
  warnings: Annotation<string[]>({
    reducer: (current, update) => [...current, ...update],
    default: () => [],
  }),
  failedAgents: Annotation<string[]>({
    reducer: (current, update) => [...current, ...update],
    default: () => [],
  }),
  answer: Annotation<string>({
    reducer: (_current, update) => update,
    default: () => '',
  }),
  citations: Annotation<string[]>({
    reducer: (_current, update) => update,
    default: () => [],
  }),
  portfolioRecommendation: Annotation<PortfolioOptimizationResult | undefined>({
    reducer: (_current, update) => update,
    default: () => undefined,
  }),
});

type WorkflowStateValue = typeof WorkflowState.State;
type WorkflowStateUpdate = typeof WorkflowState.Update;

const NO_SPECIALISTS_ANSWER =
  'We could not determine which financial analysis your question requires. ' +
  'This might be a problem on our side — please rephrase your question or contact support.';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

function sourcesFrom(results: AgentResults): SourceReference[] {
  const unique = new Map<string, SourceReference>();

  for (const result of Object.values(results)) {
    for (const source of result?.sources ?? []) {
      unique.set(source.id, source);
    }
  }

  return [...unique.values()];
}

export class FinancialAnalysisWorkflow {
  private readonly invokeGraph: (
    input: FinancialAnalysisInput,
  ) => Promise<WorkflowStateValue>;

  constructor(dependencies: FinancialAnalysisDependencies) {
    const runSpecialist = async (
      name: SpecialistName,
      run: () => Promise<AgentResult>,
    ): Promise<WorkflowStateUpdate> => {
      try {
        const result = await run();
        return {
          agentResults: { [name]: result },
          warnings: result.warnings,
        };
      } catch (error) {
        return {
          failedAgents: [name],
          warnings: [`${name} agent failed: ${errorMessage(error)}`],
        };
      }
    };

    const graph = new StateGraph(WorkflowState)
      .addNode('supervisor', async (state) => {
        try {
          const routed = await dependencies.router.route(state.query);
          const decision =
            state.portfolioRequest !== undefined && !routed.runMarket
              ? {
                  ...routed,
                  runMarket: true,
                  rationale: [
                    ...routed.rationale,
                    'portfolio input requires current market evidence',
                  ],
                }
              : routed;
          return { decision };
        } catch (error) {
          return {
            decision: {
              runMarket: true,
              runRag: true,
              runNews: true,
              period: '1y',
              rationale: ['router-fallback: running every specialist'],
            } satisfies SupervisorDecision,
            warnings: [
              `supervisor router failed: ${errorMessage(error)}; running every specialist`,
            ],
          };
        }
      })
      .addNode('market', (state) =>
        runSpecialist('market', () =>
          dependencies.marketAgent.run({
            tickers: state.tickers,
            period: state.decision.period,
          }),
        ),
      )
      .addNode('rag', (state) =>
        runSpecialist('rag', () =>
          dependencies.ragAgent.run({
            query: state.query,
            tickers: state.tickers,
          }),
        ),
      )
      .addNode('news', (state) =>
        runSpecialist('news', () =>
          dependencies.newsAgent.run({
            query: state.query,
            tickers: state.tickers,
          }),
        ),
      )
      .addNode('specialistsDone', () => ({}))
      .addNode('portfolio', async (state) => {
        if (state.portfolioRequest === undefined) {
          return {};
        }

        const marketResult = state.agentResults.market;
        if (marketResult === undefined) {
          return {
            failedAgents: ['portfolio'],
            warnings: [
              'portfolio agent failed: market evidence is unavailable',
            ],
          };
        }

        try {
          const output = await dependencies.portfolioAgent.run({
            holdings: state.portfolioRequest.holdings,
            constraints: state.portfolioRequest.constraints,
            marketResult,
          });
          return {
            agentResults: { portfolio: output.result },
            portfolioRecommendation: output.recommendation,
            warnings: output.result.warnings,
          };
        } catch (error) {
          return {
            failedAgents: ['portfolio'],
            warnings: [`portfolio agent failed: ${errorMessage(error)}`],
          };
        }
      })
      .addNode('synthesis', async (state) => {
        if (sourcesFrom(state.agentResults).length === 0) {
          throw new GroundedAnalysisError(
            'No specialist produced citable evidence.',
          );
        }

        try {
          const result = await dependencies.synthesisAgent.run({
            query: state.query,
            agentResults: state.agentResults,
          });
          return {
            answer: result.answer,
            citations: result.citations,
            warnings: result.warnings,
          };
        } catch (error) {
          throw error instanceof GroundedAnalysisError
            ? error
            : new GroundedAnalysisError(
                `Synthesis could not produce a grounded answer: ${errorMessage(error)}`,
                { cause: error },
              );
        }
      })
      .addEdge(START, 'supervisor')
      .addConditionalEdges(
        'supervisor',
        (state): SpecialistName[] | typeof END => {
          const selected: SpecialistName[] = [];
          if (state.decision.runMarket) {
            selected.push('market');
          }
          if (state.decision.runRag) {
            selected.push('rag');
          }
          if (state.decision.runNews) {
            selected.push('news');
          }
          // An empty selection means no financial analysis applies; the graph
          // ends and analyze() answers with guidance instead of evidence.
          return selected.length > 0 ? selected : END;
        },
        ['market', 'rag', 'news', END],
      )
      .addEdge('market', 'specialistsDone')
      .addEdge('rag', 'specialistsDone')
      .addEdge('news', 'specialistsDone')
      .addEdge('specialistsDone', 'portfolio')
      .addEdge('portfolio', 'synthesis')
      .addEdge('synthesis', END)
      .compile();

    this.invokeGraph = (input) =>
      graph.invoke({
        query: input.query,
        tickers: input.tickers,
        portfolioRequest: input.portfolio,
      });
  }

  async analyze(
    input: FinancialAnalysisInput,
  ): Promise<FinancialAnalysisOutput> {
    const state = await this.invokeGraph(input);
    const { decision } = state;

    if (!decision.runMarket && !decision.runRag && !decision.runNews) {
      return {
        status: 'partial',
        answer: NO_SPECIALISTS_ANSWER,
        citations: [],
        sources: [],
        warnings: [
          ...state.warnings,
          'No specialist agents were selected for this query.',
        ],
        decision,
        agentResults: state.agentResults,
      };
    }

    return {
      status: state.failedAgents.length === 0 ? 'completed' : 'partial',
      answer: state.answer,
      citations: state.citations,
      sources: sourcesFrom(state.agentResults),
      warnings: state.warnings,
      decision,
      agentResults: state.agentResults,
      portfolioRecommendation: state.portfolioRecommendation,
    };
  }
}
