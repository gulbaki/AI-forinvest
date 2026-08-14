import { z } from 'zod';

const BooleanEnvironmentValue = z.preprocess((value) => {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return value;
}, z.boolean());

const OptionalEnvironmentString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

export const EnvironmentSchema = z.object({
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default('gemini-2.5-flash'),
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default('gemini-embedding-001'),
  TAVILY_API_KEY: z.string().min(1),
  CHROMA_URL: z.url().default('http://localhost:8000'),
  MCP_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(15_000),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LANGSMITH_TRACING: BooleanEnvironmentValue.default(false),
  LANGSMITH_API_KEY: OptionalEnvironmentString,
  LANGSMITH_PROJECT: z.string().min(1).default('financial-intelligence'),
});

export type Environment = z.infer<typeof EnvironmentSchema>;
