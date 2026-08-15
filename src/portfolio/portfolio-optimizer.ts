// Why this is plain TypeScript instead of an LLM prompt: the challenge's own
// sample portfolio (AAPL/MSFT/GOOGL, min 2% dividend yield) is infeasible
// against real market data, so a trustworthy answer must be computed — the
// violated constraint, its exact shortfall, and the nearest achievable
// allocation. The search space is tiny (≤6 assets in 5% steps, ~53k
// combinations), so exhaustive enumeration is the simplest correct optimizer.

export const MAX_PORTFOLIO_ASSETS = 6;

const STEP_PERCENT = 5;
const BETA_LIMITS = { low: 0.8, medium: 1.2, high: Infinity } as const;

export interface PortfolioHolding {
  ticker: string;
  shares: number;
}

export interface PortfolioAsset {
  ticker: string;
  price: number;
  dividendYieldPercent: number;
  beta: number;
  expectedReturnPercent: number;
  sector: string;
}

export interface PortfolioConstraints {
  maxRisk: keyof typeof BETA_LIMITS;
  minDividendYield: number;
  sector: string;
}

// Input size and ticker uniqueness are enforced at the HTTP boundary
// (AnalyzeRequestDto) and asset completeness by PortfolioAgent.
export interface PortfolioOptimizationInput {
  holdings: PortfolioHolding[];
  assets: PortfolioAsset[];
  constraints: PortfolioConstraints;
}

export interface PortfolioCandidate {
  weights: Record<string, number>;
  expectedReturnPercent: number;
  dividendYieldPercent: number;
  weightedBeta: number;
}

export interface ConstraintViolation {
  constraint: 'minDividendYield' | 'maxRisk' | 'sector';
  required: number;
  actual: number;
  shortfall: number;
}

export interface PortfolioOptimizationResult {
  status: 'feasible' | 'infeasible';
  candidate: PortfolioCandidate;
  violations: ConstraintViolation[];
  currentWeights: Record<string, number>;
}

const round = (value: number): number => Number(value.toFixed(4));

function* allocations(
  assetCount: number,
  unitsLeft = 100 / STEP_PERCENT,
  prefix: number[] = [],
): Generator<number[]> {
  if (prefix.length === assetCount - 1) {
    yield [...prefix, unitsLeft * STEP_PERCENT];
    return;
  }
  for (let units = 0; units <= unitsLeft; units += 1) {
    yield* allocations(assetCount, unitsLeft - units, [
      ...prefix,
      units * STEP_PERCENT,
    ]);
  }
}

function evaluate(
  { assets, constraints }: PortfolioOptimizationInput,
  weightValues: number[],
): { candidate: PortfolioCandidate; violations: ConstraintViolation[] } {
  const weighted = (metric: (asset: PortfolioAsset) => number): number =>
    round(
      assets.reduce(
        (sum, asset, i) => sum + metric(asset) * ((weightValues[i] ?? 0) / 100),
        0,
      ),
    );

  const candidate: PortfolioCandidate = {
    weights: Object.fromEntries(
      assets.map((asset, i) => [asset.ticker, weightValues[i] ?? 0]),
    ),
    expectedReturnPercent: weighted((asset) => asset.expectedReturnPercent),
    dividendYieldPercent: weighted((asset) => asset.dividendYieldPercent),
    weightedBeta: weighted((asset) => asset.beta),
  };

  const violations: ConstraintViolation[] = [];
  if (candidate.dividendYieldPercent < constraints.minDividendYield) {
    violations.push({
      constraint: 'minDividendYield',
      required: constraints.minDividendYield,
      actual: candidate.dividendYieldPercent,
      shortfall: round(
        constraints.minDividendYield - candidate.dividendYieldPercent,
      ),
    });
  }
  const betaLimit = BETA_LIMITS[constraints.maxRisk];
  if (candidate.weightedBeta > betaLimit) {
    violations.push({
      constraint: 'maxRisk',
      required: betaLimit,
      actual: candidate.weightedBeta,
      shortfall: round(candidate.weightedBeta - betaLimit),
    });
  }
  const offSectorWeight = weighted((asset) =>
    asset.sector.toLowerCase() === constraints.sector.toLowerCase() ? 0 : 100,
  );
  if (offSectorWeight > 0) {
    violations.push({
      constraint: 'sector',
      required: 0,
      actual: offSectorWeight,
      shortfall: offSectorWeight,
    });
  }

  return { candidate, violations };
}

// Normalized so a 1.2-point dividend shortfall and a 20% off-sector weight
// are comparable when picking the "nearest" infeasible candidate.
function violationScore(
  violations: ConstraintViolation[],
  constraints: PortfolioConstraints,
): number {
  return violations.reduce((score, violation) => {
    const scale =
      violation.constraint === 'minDividendYield'
        ? Math.max(constraints.minDividendYield, 1)
        : violation.constraint === 'maxRisk'
          ? violation.required
          : 100;
    return score + violation.shortfall / scale;
  }, 0);
}

function currentWeights(input: PortfolioOptimizationInput): Record<string, number> {
  const priceByTicker = new Map(
    input.assets.map((asset) => [asset.ticker, asset.price]),
  );
  const values = input.holdings.map((holding) => {
    const price = priceByTicker.get(holding.ticker);
    if (price === undefined) {
      throw new Error(`Missing market metrics for ${holding.ticker}`);
    }
    return [holding.ticker, holding.shares * price] as const;
  });
  const total = values.reduce((sum, [, value]) => sum + value, 0);

  return Object.fromEntries(
    values.map(([ticker, value]) => [ticker, round((value / total) * 100)]),
  );
}

export class PortfolioOptimizer {
  optimize(input: PortfolioOptimizationInput): PortfolioOptimizationResult {
    type Evaluation = ReturnType<typeof evaluate>;
    let best: Evaluation | undefined;
    let nearest: Evaluation | undefined;
    let nearestScore = Infinity;

    for (const weightValues of allocations(input.assets.length)) {
      const evaluation = evaluate(input, weightValues);

      if (evaluation.violations.length === 0) {
        if (
          best === undefined ||
          evaluation.candidate.expectedReturnPercent >
            best.candidate.expectedReturnPercent
        ) {
          best = evaluation;
        }
      } else {
        const score = violationScore(evaluation.violations, input.constraints);
        if (
          score < nearestScore ||
          (score === nearestScore &&
            evaluation.candidate.expectedReturnPercent >
              (nearest?.candidate.expectedReturnPercent ?? -Infinity))
        ) {
          nearest = evaluation;
          nearestScore = score;
        }
      }
    }

    // assets is non-empty, so at least one allocation was evaluated.
    const selected = (best ?? nearest) as Evaluation;

    return {
      status: best === undefined ? 'infeasible' : 'feasible',
      candidate: selected.candidate,
      violations: selected.violations,
      currentWeights: currentWeights(input),
    };
  }
}
