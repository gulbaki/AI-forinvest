import { Annotation, END, START, StateGraph } from '@langchain/langgraph';

import type { AgentResult } from '../analysis/agent-result.js';
import type { SourceReference } from '../analysis/source-reference.js';
import type { MarketAgentInput } from '../market/market-agent-input.js';
import type { NewsAgentInput } from '../news/news-agent.js';
import type { RagAgentInput } from '../rag/rag-agent.js';
import type {
  SynthesisAgentInput,
  SynthesisAgentOutput,
} from '../synthesis/synthesis-agent.js';
import type {
  SupervisorDecision,
  SupervisorRouter,
} from './supervisor-router.js';

type SpecialistName = 'market' | 'rag' | 'news';
type AgentResults = Partial<Record<SpecialistName, AgentResult>>;

export interface FinancialAnalysisInput {
  query: string;
  tickers: string[];
}

export interface FinancialAnalysisOutput {
  status: 'completed' | 'partial';
  answer: string;
  citations: string[];
  sources: SourceReference[];
  warnings: string[];
  decision: SupervisorDecision;
  agentResults: AgentResults;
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

export interface FinancialAnalysisDependencies {
  router: SupervisorRouter;
  marketAgent: MarketAgentPort;
  ragAgent: RagAgentPort;
  newsAgent: NewsAgentPort;
  synthesisAgent: SynthesisAgentPort;
}

const WorkflowState = Annotation.Root({
  query: Annotation<string>(),
  tickers: Annotation<string[]>(),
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
});

type WorkflowStateValue = typeof WorkflowState.State;
type WorkflowStateUpdate = typeof WorkflowState.Update;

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
      .addNode('supervisor', (state) => ({
        decision: dependencies.router.route(state.query),
      }))
      .addNode('market', (state) =>
        state.decision.runMarket
          ? runSpecialist('market', () =>
              dependencies.marketAgent.run({
                tickers: state.tickers,
                period: state.decision.period,
              }),
            )
          : {},
      )
      .addNode('rag', (state) =>
        state.decision.runRag
          ? runSpecialist('rag', () =>
              dependencies.ragAgent.run({ query: state.query }),
            )
          : {},
      )
      .addNode('news', (state) =>
        state.decision.runNews
          ? runSpecialist('news', () =>
              dependencies.newsAgent.run({
                query: state.query,
                tickers: state.tickers,
              }),
            )
          : {},
      )
      .addNode('synthesis', async (state) => {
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
          return {
            answer: 'Analysis could not be synthesized from the available evidence.',
            failedAgents: ['synthesis'],
            warnings: [`synthesis agent failed: ${errorMessage(error)}`],
          };
        }
      })
      .addEdge(START, 'supervisor')
      .addEdge('supervisor', 'market')
      .addEdge('market', 'rag')
      .addEdge('rag', 'news')
      .addEdge('news', 'synthesis')
      .addEdge('synthesis', END)
      .compile();

    this.invokeGraph = (input) => graph.invoke(input);
  }

  async analyze(input: FinancialAnalysisInput): Promise<FinancialAnalysisOutput> {
    const state = await this.invokeGraph(input);

    return {
      status: state.failedAgents.length === 0 ? 'completed' : 'partial',
      answer: state.answer,
      citations: state.citations,
      sources: sourcesFrom(state.agentResults),
      warnings: state.warnings,
      decision: state.decision,
      agentResults: state.agentResults,
    };
  }
}
