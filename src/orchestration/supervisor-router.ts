import { z } from 'zod';

import type { StructuredLlmPort } from '../ai/structured-llm.port.js';
import { MarketPeriodSchema } from '../market/market-agent-input.js';

// An all-false decision is valid: it signals that no financial analysis
// applies to the query, and the workflow answers with guidance instead of
// running specialists.
export const SupervisorDecisionSchema = z.object({
  runMarket: z.boolean(),
  runRag: z.boolean(),
  runNews: z.boolean(),
  period: MarketPeriodSchema,
  rationale: z.array(z.string()),
});

export type SupervisorDecision = z.infer<typeof SupervisorDecisionSchema>;

export interface SupervisorRouterPort {
  route(query: string): Promise<SupervisorDecision>;
}

const SUPERVISOR_SYSTEM_PROMPT = [
  'You are the supervisor of a financial analysis system.',
  'Decide which specialist agents a query needs. Select only the agents required to answer it; if the query does not need any financial analysis at all, select no agents.',
  '- runMarket: the query needs market data such as prices, historical performance, returns, dividends, company fundamentals, or portfolio optimization inputs (Yahoo Finance).',
  '- runRag: the query can be answered from company filings and reports, such as 10-K risk factors, reported financial performance, or sector and industry analysis documents.',
  '- runNews: the query asks about latest news, current events, or recent developments.',
  '- period: the market history window to fetch. Use "5y" when the query spans multiple years (for example "the last 5 years"); otherwise prefer "1y".',
  '- rationale: one short reason per selected agent.',
].join('\n');

export class LlmSupervisorRouter implements SupervisorRouterPort {
  constructor(private readonly llm: StructuredLlmPort) {}

  route(query: string): Promise<SupervisorDecision> {
    return this.llm.invoke({
      runName: 'supervisor-router',
      systemPrompt: SUPERVISOR_SYSTEM_PROMPT,
      userPrompt: query,
      schema: SupervisorDecisionSchema,
    });
  }
}
