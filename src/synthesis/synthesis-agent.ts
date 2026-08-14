import { z } from 'zod';

import type { StructuredLlmPort } from '../ai/structured-llm.port.js';
import type { AgentResult } from '../analysis/agent-result.js';

const SynthesisOutputSchema = z.object({
  answer: z.string().min(1),
  citations: z.array(z.string()),
  warnings: z.array(z.string()),
});

export interface SynthesisAgentInput {
  query: string;
  agentResults: Partial<
    Record<'market' | 'rag' | 'news' | 'portfolio', AgentResult>
  >;
}

export interface SynthesisAgentOutput {
  answer: string;
  citations: string[];
  warnings: string[];
}

export class SynthesisAgent {
  constructor(private readonly llm: StructuredLlmPort) {}

  async run(input: SynthesisAgentInput): Promise<SynthesisAgentOutput> {
    const validSourceIds = new Set(
      Object.values(input.agentResults).flatMap((result) =>
        result === undefined ? [] : result.sources.map((source) => source.id),
      ),
    );
    const output = await this.llm.invoke({
      runName: 'financial-synthesis',
      systemPrompt:
        'You are a financial research synthesizer. Use only the supplied evidence. Cite claims with source IDs in square brackets. Never invent sources or figures. State uncertainty and constraint violations. Do not expose private reasoning.',
      userPrompt: JSON.stringify({
        query: input.query,
        evidence: input.agentResults,
      }),
      schema: SynthesisOutputSchema,
    });
    const citations = output.citations.filter((id) => validSourceIds.has(id));
    const invalidCitationCount = output.citations.length - citations.length;

    return {
      answer: output.answer,
      citations,
      warnings:
        invalidCitationCount === 0
          ? output.warnings
          : [
              ...output.warnings,
              `${invalidCitationCount} unsupported citation(s) were removed.`,
            ],
    };
  }
}
