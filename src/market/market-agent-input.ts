import { z } from 'zod';

export const MarketPeriodSchema = z.enum(['1mo', '3mo', '6mo', '1y', '5y']);

export type MarketPeriod = z.infer<typeof MarketPeriodSchema>;

export const MarketAgentInputSchema = z.object({
  tickers: z.array(z.string().regex(/^[A-Z][A-Z0-9.-]*$/)).min(1),
  period: MarketPeriodSchema,
});

export type MarketAgentInput = z.infer<typeof MarketAgentInputSchema>;
