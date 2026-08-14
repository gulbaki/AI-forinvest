import type { z } from 'zod';

export interface StructuredLlmRequest<T> {
  runName: string;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
}

export interface StructuredLlmPort {
  invoke<T>(request: StructuredLlmRequest<T>): Promise<T>;
}

