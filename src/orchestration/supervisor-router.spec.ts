import type {
  StructuredLlmPort,
  StructuredLlmRequest,
} from '../ai/structured-llm.port.js';
import {
  LlmSupervisorRouter,
  SupervisorDecisionSchema,
  type SupervisorDecision,
} from './supervisor-router.js';

describe('LlmSupervisorRouter', () => {
  it('delegates the routing decision to the structured LLM', async () => {
    const decision: SupervisorDecision = {
      runMarket: true,
      runRag: true,
      runNews: false,
      period: '5y',
      rationale: ['five-year performance needs market history and filings'],
    };
    const requests: StructuredLlmRequest<Record<string, unknown>>[] = [];
    const llm: StructuredLlmPort = {
      invoke: jest.fn(
        <T extends Record<string, unknown>>(
          request: StructuredLlmRequest<T>,
        ): Promise<T> => {
          requests.push(request);
          return Promise.resolve(decision as unknown as T);
        },
      ),
    };
    const router = new LlmSupervisorRouter(llm);

    await expect(
      router.route(
        "How has AAPL's financial performance been over the last 5 years?",
      ),
    ).resolves.toEqual(decision);

    expect(requests).toHaveLength(1);
    expect(requests[0]?.runName).toBe('supervisor-router');
    expect(requests[0]?.schema).toBe(SupervisorDecisionSchema);
    expect(requests[0]?.userPrompt).toBe(
      "How has AAPL's financial performance been over the last 5 years?",
    );
    expect(requests[0]?.systemPrompt).toContain('runMarket');
  });

  it('rejects decisions with an unsupported market period', () => {
    const parsed = SupervisorDecisionSchema.safeParse({
      runMarket: true,
      runRag: false,
      runNews: false,
      period: '10y',
      rationale: [],
    });

    expect(parsed.success).toBe(false);
  });

  it.each([
    {
      query: "How has AAPL's financial performance been over the last 5 years?",
      expected: { runMarket: true, runRag: true, period: '5y' },
    },
    {
      query: "What are MSFT's risk factors?",
      expected: { runRag: true },
    },
    {
      query: 'What trends are being seen in the Tech sector?',
      expected: { runRag: true },
    },
    {
      query: 'Optimize this portfolio',
      expected: { runMarket: true },
    },
    {
      query: 'What do the latest news say about the portfolio?',
      expected: { runNews: true },
    },
  ])('enforces required evidence for "$query"', async ({ query, expected }) => {
    const unreliableDecision: SupervisorDecision = {
      runMarket: false,
      runRag: false,
      runNews: false,
      period: '1y',
      rationale: [],
    };
    const llm: StructuredLlmPort = {
      invoke: jest.fn(
        <T extends Record<string, unknown>>(
          request: StructuredLlmRequest<T>,
        ): Promise<T> => {
          void request;
          return Promise.resolve(unreliableDecision as unknown as T);
        },
      ),
    };

    await expect(new LlmSupervisorRouter(llm).route(query)).resolves.toEqual(
      expect.objectContaining(expected),
    );
  });
});
