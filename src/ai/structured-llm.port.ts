import type { z } from 'zod';

export interface StructuredLlmRequest<T extends Record<string, unknown>> {
  runName: string;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
}

export interface StructuredLlmPort {
  invoke<T extends Record<string, unknown>>(
    request: StructuredLlmRequest<T>,
  ): Promise<T>;
}

