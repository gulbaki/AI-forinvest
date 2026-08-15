import { fakeModel } from '@langchain/core/testing';
import { z } from 'zod';

import { LangChainStructuredLlm } from './langchain-structured-llm.js';

const AnswerSchema = z.object({ answer: z.string() });

describe('LangChainStructuredLlm', () => {
  it('returns structured model output after schema validation', async () => {
    const model = fakeModel().structuredResponse({ answer: 'grounded answer' });
    const llm = new LangChainStructuredLlm(model);

    const result = await llm.invoke({
      runName: 'test-answer',
      systemPrompt: 'Use supplied evidence.',
      userPrompt: 'Summarize AAPL.',
      schema: AnswerSchema,
    });

    expect(result).toEqual({ answer: 'grounded answer' });
  });

  it('rejects structured output that violates the requested schema', async () => {
    const model = fakeModel().structuredResponse({ answer: 42 });
    const llm = new LangChainStructuredLlm(model);

    await expect(
      llm.invoke({
        runName: 'test-invalid-answer',
        systemPrompt: 'Use supplied evidence.',
        userPrompt: 'Summarize AAPL.',
        schema: AnswerSchema,
      }),
    ).rejects.toThrow();
  });

});
