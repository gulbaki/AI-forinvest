import { EnvironmentSchema } from './environment.js';

describe('EnvironmentSchema', () => {
  it('applies safe defaults while requiring external service credentials', () => {
    const environment = EnvironmentSchema.parse({
      GEMINI_API_KEY: 'gemini-test-key',
      BRAVE_API_KEY: 'brave-test-key',
    });

    expect(environment).toMatchObject({
      GEMINI_MODEL: 'gemini-2.5-flash',
      GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
      CHROMA_URL: 'http://localhost:8000',
      PORT: 3000,
      LANGSMITH_TRACING: false,
    });
  });

  it('rejects missing credentials', () => {
    expect(() => EnvironmentSchema.parse({})).toThrow();
  });

  it('treats a blank optional LangSmith key from the env template as unset', () => {
    const environment = EnvironmentSchema.parse({
      GEMINI_API_KEY: 'gemini-test-key',
      BRAVE_API_KEY: 'brave-test-key',
      LANGSMITH_TRACING: 'false',
      LANGSMITH_API_KEY: '',
    });

    expect(environment.LANGSMITH_API_KEY).toBeUndefined();
  });
});
