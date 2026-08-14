import type { OnModuleDestroy } from '@nestjs/common';

import { createGeminiStructuredLlm } from '../ai/gemini-structured-llm.factory.js';
import { EnvironmentSchema } from '../config/environment.js';
import {
  isTransientMcpError,
  ManagedMcpToolClient,
} from '../mcp/managed-mcp-tool-client.js';
import { createMcpServerConfigs } from '../mcp/mcp-server-config.js';
import { StdioMcpSessionFactory } from '../mcp/stdio-mcp-session-factory.js';
import { MarketAgent } from '../market/market-agent.js';
import { NewsAgent } from '../news/news-agent.js';
import { PortfolioAgent } from '../portfolio/portfolio-agent.js';
import { PortfolioOptimizer } from '../portfolio/portfolio-optimizer.js';
import { createChromaVectorStore } from '../rag/chroma-vector-store.factory.js';
import { createGeminiEmbeddingProvider } from '../rag/gemini-embedding-provider.js';
import { RagAgent } from '../rag/rag-agent.js';
import { RetrieverService } from '../rag/retriever.service.js';
import { SynthesisAgent } from '../synthesis/synthesis-agent.js';
import type { FinancialWorkflowProvider } from '../analysis/analysis.service.js';
import { FinancialAnalysisWorkflow } from './financial-analysis.workflow.js';
import { SupervisorRouter } from './supervisor-router.js';

export class RuntimeWorkflowProvider
  implements FinancialWorkflowProvider, OnModuleDestroy
{
  private workflow?: FinancialAnalysisWorkflow;
  private mcpClient?: ManagedMcpToolClient;

  constructor(private readonly environment: NodeJS.ProcessEnv) {}

  get(): FinancialAnalysisWorkflow {
    if (this.workflow !== undefined) {
      return this.workflow;
    }

    const environment = EnvironmentSchema.parse(this.environment);
    const embeddings = createGeminiEmbeddingProvider(environment);
    const vectorStore = createChromaVectorStore(environment, embeddings);
    const mcpFactory = new StdioMcpSessionFactory(
      createMcpServerConfigs({ tavilyApiKey: environment.TAVILY_API_KEY }),
    );
    this.mcpClient = new ManagedMcpToolClient(
      mcpFactory,
      isTransientMcpError,
      environment.MCP_TIMEOUT_MS,
    );
    const llm = createGeminiStructuredLlm(environment);

    this.workflow = new FinancialAnalysisWorkflow({
      router: new SupervisorRouter(),
      marketAgent: new MarketAgent(this.mcpClient),
      ragAgent: new RagAgent(new RetrieverService(vectorStore)),
      newsAgent: new NewsAgent(this.mcpClient),
      portfolioAgent: new PortfolioAgent(new PortfolioOptimizer()),
      synthesisAgent: new SynthesisAgent(llm),
    });

    return this.workflow;
  }

  async onModuleDestroy(): Promise<void> {
    await this.mcpClient?.close();
  }
}
