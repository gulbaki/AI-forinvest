import { fakeModel } from '@langchain/core/testing';

import { LangChainStructuredLlm } from '../ai/langchain-structured-llm.js';
import { SynthesisAgent } from './synthesis-agent.js';

describe('SynthesisAgent', () => {
  it('returns a cited structured answer', async () => {
    const llm = new LangChainStructuredLlm(
      fakeModel().structuredResponse({
        answer: 'AAPL returned 25% over the period [yahoo-AAPL-5y].',
        citations: ['yahoo-AAPL-5y'],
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
});
