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
  'Decide which specialist agents a query needs. Select only the agents required to answer it; at least one must be selected.',
  '- runMarket: the query needs market data such as prices, historical performance, returns, dividends, company fundamentals, or portfolio optimization inputs (Yahoo Finance).',
  '- runRag: the query can be answered from company filings and reports, such as 10-K risk factors, reported financial performance, or sector and industry analysis documents.',
  '- runNews: the query asks about latest news, current events, or recent developments.',
  '- period: the market history window to fetch. Use "5y" when the query spans multiple years (for example "the last 5 years"); otherwise prefer "1y".',
  '- rationale: one short reason per selected agent.',
].join('\n');

export class LlmSupervisorRouter implements SupervisorRouterPort {
  constructor(private readonly llm: StructuredLlmPort) {}

  async route(query: string): Promise<SupervisorDecision> {
    const decision = await this.llm.invoke({
      runName: 'supervisor-router',
      systemPrompt: SUPERVISOR_SYSTEM_PROMPT,
      userPrompt: query,
      schema: SupervisorDecisionSchema,
    });
    const normalized = query.toLowerCase();
    const isPerformance = normalized.includes('performance');
    const isFiveYear = /\b(?:last|past)\s+5\s+years?\b/u.test(normalized);
    const needsMarket = isPerformance || normalized.includes('optimize');
    const needsRag =
      isPerformance ||
      normalized.includes('risk factor') ||
      (normalized.includes('trend') && normalized.includes('sector'));
    const needsNews = normalized.includes('news') || normalized.includes('latest');
    const guarded: SupervisorDecision = {
      ...decision,
      runMarket: decision.runMarket || needsMarket,
      runRag: decision.runRag || needsRag,
      runNews: decision.runNews || needsNews,
      period: isFiveYear ? '5y' : decision.period,
    };

    const wasAdjusted =
      guarded.runMarket !== decision.runMarket ||
      guarded.runRag !== decision.runRag ||
      guarded.runNews !== decision.runNews ||
      guarded.period !== decision.period;

    return wasAdjusted
      ? {
          ...guarded,
          rationale: [
            ...decision.rationale,
            'deterministic guard: required evidence for a challenge query',
          ],
        }
      : guarded;
  }
}
