import { z } from 'zod';

const HoldingSchema = z.object({
  ticker: z.string().regex(/^[A-Z][A-Z0-9.-]*$/),
  shares: z.number().positive(),
});

const AssetSchema = z.object({
  ticker: z.string().regex(/^[A-Z][A-Z0-9.-]*$/),
  price: z.number().positive(),
  dividendYieldPercent: z.number().nonnegative(),
  beta: z.number().nonnegative(),
  expectedReturnPercent: z.number(),
  sector: z.string().min(1),
});

export const MAX_PORTFOLIO_ASSETS = 6;
const MAX_CANDIDATES = 100_000;

function hasUniqueTickers(items: Array<{ ticker: string }>): boolean {
  return new Set(items.map((item) => item.ticker)).size === items.length;
}

export const PortfolioOptimizationInputSchema = z.object({
  holdings: z
    .array(HoldingSchema)
    .min(1)
    .max(MAX_PORTFOLIO_ASSETS)
    .refine(hasUniqueTickers, 'Holding tickers must be unique'),
  assets: z
    .array(AssetSchema)
    .min(1)
    .max(MAX_PORTFOLIO_ASSETS)
    .refine(hasUniqueTickers, 'Asset tickers must be unique'),
  constraints: z.object({
    maxRisk: z.enum(['low', 'medium', 'high']),
    minDividendYield: z.number().nonnegative(),
    sector: z.string().min(1),
  }),
});

export type PortfolioOptimizationInput = z.infer<
  typeof PortfolioOptimizationInputSchema
>;

export type PortfolioHolding = PortfolioOptimizationInput['holdings'][number];
export type PortfolioConstraints = PortfolioOptimizationInput['constraints'];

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
  evaluatedCandidates: number;
}

const riskBetaThreshold = {
  low: 0.8,
  medium: 1.2,
  high: Number.POSITIVE_INFINITY,
} as const;

function round(value: number): number {
  return Number(value.toFixed(4));
}

function* enumerateWeights(
  assetCount: number,
  stepPercent: number,
): Generator<number[]> {
  const totalUnits = 100 / stepPercent;

  function* visit(
    index: number,
    remaining: number,
    weights: number[],
  ): Generator<number[]> {
    if (index === assetCount - 1) {
      yield [...weights, remaining * stepPercent];
      return;
    }

    for (let units = 0; units <= remaining; units += 1) {
      yield* visit(index + 1, remaining - units, [
        ...weights,
        units * stepPercent,
      ]);
    }
  }

  yield* visit(0, totalUnits, []);
}

function currentWeights(
  input: PortfolioOptimizationInput,
): Record<string, number> {
  const assetByTicker = new Map(
    input.assets.map((asset) => [asset.ticker, asset]),
  );
  const values = input.holdings.map((holding) => {
    const asset = assetByTicker.get(holding.ticker);
    if (asset === undefined) {
      throw new Error(`Missing market metrics for ${holding.ticker}`);
    }
    return { ticker: holding.ticker, value: holding.shares * asset.price };
  });
  const total = values.reduce((sum, item) => sum + item.value, 0);

  return Object.fromEntries(
    values.map((item) => [item.ticker, round((item.value / total) * 100)]),
  );
}

function evaluateCandidate(
  input: PortfolioOptimizationInput,
  weightValues: number[],
): { candidate: PortfolioCandidate; violations: ConstraintViolation[] } {
  const weights = Object.fromEntries(
    input.assets.map((asset, index) => [
      asset.ticker,
      weightValues[index] ?? 0,
    ]),
  );
  const weighted = (
    select: (asset: PortfolioOptimizationInput['assets'][number]) => number,
  ) =>
    input.assets.reduce(
      (sum, asset, index) =>
        sum + select(asset) * ((weightValues[index] ?? 0) / 100),
      0,
    );
  const dividendYieldPercent = round(
    weighted((asset) => asset.dividendYieldPercent),
  );
  const weightedBeta = round(weighted((asset) => asset.beta));
  const expectedReturnPercent = round(
    weighted((asset) => asset.expectedReturnPercent),
  );
  const violations: ConstraintViolation[] = [];

  if (dividendYieldPercent < input.constraints.minDividendYield) {
    violations.push({
      constraint: 'minDividendYield',
      required: input.constraints.minDividendYield,
      actual: dividendYieldPercent,
      shortfall: round(
        input.constraints.minDividendYield - dividendYieldPercent,
      ),
    });
  }

  const betaThreshold = riskBetaThreshold[input.constraints.maxRisk];
  if (weightedBeta > betaThreshold) {
    violations.push({
      constraint: 'maxRisk',
      required: betaThreshold,
      actual: weightedBeta,
      shortfall: round(weightedBeta - betaThreshold),
    });
  }

  const mismatchedSectorWeight = round(
    input.assets.reduce((sum, asset, index) => {
      const matches =
        asset.sector.toLowerCase() === input.constraints.sector.toLowerCase();
      return matches ? sum : sum + (weightValues[index] ?? 0);
    }, 0),
  );
  if (mismatchedSectorWeight > 0) {
    violations.push({
      constraint: 'sector',
      required: 0,
      actual: mismatchedSectorWeight,
      shortfall: mismatchedSectorWeight,
    });
  }

  return {
    candidate: {
      weights,
      expectedReturnPercent,
      dividendYieldPercent,
      weightedBeta,
    },
    violations,
  };
}

function violationScore(
  input: PortfolioOptimizationInput,
  violations: ConstraintViolation[],
): number {
  return violations.reduce((score, violation) => {
    if (violation.constraint === 'sector') {
      return score + violation.shortfall / 100;
    }
    if (violation.constraint === 'maxRisk') {
      return score + violation.shortfall / violation.required;
    }
    const denominator = Math.max(input.constraints.minDividendYield, 1);
    return score + violation.shortfall / denominator;
  }, 0);
}

export class PortfolioOptimizer {
  optimize(rawInput: PortfolioOptimizationInput): PortfolioOptimizationResult {
    const input = PortfolioOptimizationInputSchema.parse(rawInput);
    let bestFeasible: ReturnType<typeof evaluateCandidate> | undefined;
    let nearest: ReturnType<typeof evaluateCandidate> | undefined;
    let nearestScore = Number.POSITIVE_INFINITY;
    let evaluatedCandidates = 0;

    for (const weights of enumerateWeights(input.assets.length, 5)) {
      evaluatedCandidates += 1;
      if (evaluatedCandidates > MAX_CANDIDATES) {
        throw new Error('Portfolio candidate budget exceeded');
      }

      const evaluation = evaluateCandidate(input, weights);
      if (evaluation.violations.length === 0) {
        if (
          bestFeasible === undefined ||
          evaluation.candidate.expectedReturnPercent >
            bestFeasible.candidate.expectedReturnPercent ||
          (evaluation.candidate.expectedReturnPercent ===
            bestFeasible.candidate.expectedReturnPercent &&
            evaluation.candidate.weightedBeta <
              bestFeasible.candidate.weightedBeta)
        ) {
          bestFeasible = evaluation;
        }
      }

      const score = violationScore(input, evaluation.violations);
      if (
        score < nearestScore ||
        (score === nearestScore &&
          (nearest === undefined ||
            evaluation.candidate.expectedReturnPercent >
              nearest.candidate.expectedReturnPercent))
      ) {
        nearest = evaluation;
        nearestScore = score;
      }
    }

    const selected = bestFeasible ?? nearest;

    if (selected === undefined) {
      throw new Error('No portfolio candidates could be generated');
    }

    return {
      status: bestFeasible === undefined ? 'infeasible' : 'feasible',
      candidate: selected.candidate,
      violations: selected.violations,
      currentWeights: currentWeights(input),
      evaluatedCandidates,
    };
  }
}
