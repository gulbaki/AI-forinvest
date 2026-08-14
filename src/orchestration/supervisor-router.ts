import type { MarketPeriod } from '../market/market-agent-input.js';

export interface SupervisorDecision {
  runMarket: boolean;
  runRag: boolean;
  runNews: boolean;
  period: MarketPeriod;
  rationale: string[];
}

export class SupervisorRouter {
  route(query: string): SupervisorDecision {
    const normalized = query.toLowerCase();
    const runMarket =
      /performance|historical|price|return|optimi[sz]e|portfolio/.test(
        normalized,
      );
    const runRag =
      /performance|financial|risk|factor|trend|sector|report|document/.test(
        normalized,
      );
    const runNews = /latest|news|current|today|recent/.test(normalized);
    const period: MarketPeriod =
      /(?:last\s+)?5\s*-?years?|five\s*-?years?/.test(normalized)
        ? '5y'
        : '1y';
    const rationale: string[] = [];

    if (runMarket) {
      rationale.push('historical-or-portfolio-data');
    }
    if (runRag) {
      rationale.push('company-document-context');
    }
    if (runNews) {
      rationale.push('current-news-context');
    }

    return { runMarket, runRag, runNews, period, rationale };
  }
}
