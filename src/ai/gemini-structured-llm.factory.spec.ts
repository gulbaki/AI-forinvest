import { fakeModel } from '@langchain/core/testing';

import { createGeminiStructuredLlm } from './gemini-structured-llm.factory.js';

describe('createGeminiStructuredLlm', () => {
  it('creates a deterministic Gemini model with framework retries disabled', () => {
    const configs: unknown[] = [];

    createGeminiStructuredLlm(
      {
        GEMINI_API_KEY: 'gemini-test-key',
        GEMINI_MODEL: 'gemini-2.5-flash',
      },
      (config) => {
        configs.push(config);
        return fakeModel();
      },
    );

    expect(configs).toEqual([
      {
        apiKey: 'gemini-test-key',
        model: 'gemini-2.5-flash',
        temperature: 0,
        maxRetries: 0,
      },
    ]);
  });
});
