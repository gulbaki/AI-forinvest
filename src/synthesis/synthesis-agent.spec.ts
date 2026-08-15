import { fakeModel } from '@langchain/core/testing';

import { LangChainStructuredLlm } from '../ai/langchain-structured-llm.js';
import { GroundedAnalysisError } from '../orchestration/grounded-analysis.error.js';
import { SynthesisAgent } from './synthesis-agent.js';

describe('SynthesisAgent', () => {
  it('returns a cited structured answer', async () => {
    const llm = new LangChainStructuredLlm(
      fakeModel().structuredResponse({
        claims: [
          {
            text: 'AAPL returned 25% over the period.',
            sourceIds: ['yahoo-AAPL-5y'],
          },
        ],
        warnings: [],
      }),
    );
    const agent = new SynthesisAgent(llm);

    const result = await agent.run({
      query: 'How did AAPL perform?',
      agentResults: {
        market: {
          summary: '{"totalReturnPercent":25}',
          sources: [
            {
              id: 'yahoo-AAPL-5y',
              kind: 'market',
              title: 'Yahoo Finance AAPL',
            },
          ],
          warnings: [],
        },
      },
    });

    expect(result).toEqual({
      answer: 'AAPL returned 25% over the period [yahoo-AAPL-5y].',
      citations: ['yahoo-AAPL-5y'],
      warnings: [],
    });
  });

  it('rejects unsupported inline citations', async () => {
    const llm = new LangChainStructuredLlm(
      fakeModel().structuredResponse({
        claims: [
          {
            text: 'AAPL returned 25%.',
            sourceIds: ['invented-source'],
          },
        ],
        warnings: [],
      }),
    );
    const agent = new SynthesisAgent(llm);

    await expect(
      agent.run({
        query: 'How did AAPL perform?',
        agentResults: {
          market: {
            summary: 'market evidence',
            sources: [
              {
                id: 'yahoo-AAPL-5y',
                kind: 'market',
                title: 'Yahoo Finance AAPL',
              },
            ],
            warnings: [],
          },
        },
      }),
    ).rejects.toBeInstanceOf(GroundedAnalysisError);
  });

  it('retries once when the model uses an unsupported source id', async () => {
    const invoke = jest
      .fn()
      .mockResolvedValueOnce({
        claims: [{ text: 'The portfolio was optimized.', sourceIds: ['portfolio-optimization'] }],
        warnings: [],
      })
      .mockResolvedValueOnce({
        claims: [{ text: 'The portfolio was optimized.', sourceIds: ['portfolio'] }],
        warnings: [],
      });
    const agent = new SynthesisAgent({ invoke });

    await expect(
      agent.run({
        query: 'Optimize this portfolio',
        agentResults: {
          portfolio: {
            summary: 'deterministic recommendation',
            sources: [
              {
                id: 'portfolio',
                kind: 'market',
                title: 'Deterministic portfolio optimization',
              },
            ],
            warnings: [],
          },
        },
      }),
    ).resolves.toEqual({
      answer: 'The portfolio was optimized [portfolio].',
      citations: ['portfolio'],
      warnings: [],
    });
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('does not call the model when there is no citable evidence', async () => {
    const invoke = jest.fn();
    const agent = new SynthesisAgent({ invoke });

    await expect(
      agent.run({
        query: 'What happened?',
        agentResults: {},
      }),
    ).rejects.toBeInstanceOf(GroundedAnalysisError);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('renders every structured claim with its own citations', async () => {
    const llm = new LangChainStructuredLlm(
      fakeModel().structuredResponse({
        claims: [
          {
            text: 'Apple Inc. revenue grew.',
            sourceIds: ['yahoo-AAPL-5y'],
          },
          {
            text: 'U.S. market data remains volatile.',
            sourceIds: ['yahoo-AAPL-5y'],
          },
        ],
        warnings: [],
      }),
    );
    const agent = new SynthesisAgent(llm);

    await expect(
      agent.run({
        query: 'How did the portfolio perform?',
        agentResults: {
          market: {
            summary: 'market evidence',
            sources: [
              {
                id: 'yahoo-AAPL-5y',
                kind: 'market',
                title: 'Yahoo Finance AAPL',
              },
            ],
            warnings: [],
          },
        },
      }),
    ).resolves.toEqual({
      answer:
        'Apple Inc. revenue grew [yahoo-AAPL-5y]. U.S. market data remains volatile [yahoo-AAPL-5y].',
      citations: ['yahoo-AAPL-5y'],
      warnings: [],
    });
  });
});
