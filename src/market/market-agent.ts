import type { AgentResult } from '../analysis/agent-result.js';
import { extractMcpJson } from '../mcp/mcp-content.js';
import type { McpToolPort } from '../mcp/mcp-tool.port.js';
import {
  MarketAgentInputSchema,
  type MarketAgentInput,
} from './market-agent-input.js';

interface MarketSummary {
  ticker: string;
  observations: number;
  startClose?: number;
  endClose?: number;
  totalReturnPercent?: number;
  currentPrice?: number;
  dividendYield?: number;
  sector?: string;
  beta?: number;
}

function getNumber(
  record: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

function getString(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function summarizeTicker(
  ticker: string,
  historyResponse: unknown,
  infoResponse: unknown,
): MarketSummary {
  const history = extractMcpJson(historyResponse);
  if (!Array.isArray(history)) {
    throw new Error(
      `Yahoo Finance returned invalid historical prices for ${ticker}`,
    );
  }
  const rows = Array.isArray(history)
    ? history.filter(
        (row): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];
  const closes = rows
    .map((row) => getNumber(row, 'Close'))
    .filter((close): close is number => close !== undefined);
  const startClose = closes[0];
  const endClose = closes.at(-1);
  if (closes.length === 0) {
    throw new Error(
      `Yahoo Finance returned invalid historical prices for ${ticker}`,
    );
  }
  const info = extractMcpJson(infoResponse);
  if (typeof info !== 'object' || info === null || Array.isArray(info)) {
    throw new Error(
      `Yahoo Finance returned invalid stock information for ${ticker}`,
    );
  }
  const infoRecord = info as Record<string, unknown>;
  if (getNumber(infoRecord, 'currentPrice') === undefined) {
    throw new Error(
      `Yahoo Finance returned incomplete stock information for ${ticker}`,
    );
  }
  const totalReturnPercent =
    startClose === undefined || endClose === undefined || startClose === 0
      ? undefined
      : Number((((endClose - startClose) / startClose) * 100).toFixed(2));

  return {
    ticker,
    observations: closes.length,
    startClose,
    endClose,
    totalReturnPercent,
    currentPrice: getNumber(infoRecord, 'currentPrice'),
    dividendYield: getNumber(infoRecord, 'dividendYield'),
    sector: getString(infoRecord, 'sector'),
    beta: getNumber(infoRecord, 'beta'),
  };
}

export class MarketAgent {
  constructor(private readonly mcp: McpToolPort) {}

  async run(input: MarketAgentInput): Promise<AgentResult> {
    const validated = MarketAgentInputSchema.parse(input);
    const summaries: MarketSummary[] = [];

    for (const ticker of validated.tickers) {
      const history = await this.mcp.callTool({
        server: 'yahoo-finance',
        tool: 'get_historical_stock_prices',
        arguments: { ticker, period: validated.period, interval: '1d' },
      });
      const info = await this.mcp.callTool({
        server: 'yahoo-finance',
        tool: 'get_stock_info',
        arguments: { ticker },
      });

      summaries.push(summarizeTicker(ticker, history, info));
    }

    return {
      summary: JSON.stringify({
        period: validated.period,
        tickers: summaries,
      }),
      sources: validated.tickers.map((ticker) => ({
        id: `yahoo-${ticker}-${validated.period}`,
        kind: 'market' as const,
        title: `Yahoo Finance market data for ${ticker} (${validated.period})`,
      })),
      warnings: [],
    };
  }
}
