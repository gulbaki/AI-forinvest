import { z } from 'zod';

import type { StructuredLlmPort } from '../ai/structured-llm.port.js';
import type { AgentResult } from '../analysis/agent-result.js';
import { GroundedAnalysisError } from '../orchestration/grounded-analysis.error.js';

const SynthesisOutputSchema = z.object({
  claims: z
    .array(
      z.object({
        text: z
          .string()
          .min(1)
          .refine(
            (text) => !text.includes('[') && !text.includes(']'),
            'Claim text must not contain citation brackets',
          ),
        sourceIds: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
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
    if (validSourceIds.size === 0) {
      throw new GroundedAnalysisError(
        'No citable evidence is available for synthesis.',
      );
    }

    const request = {
      runName: 'financial-synthesis',
      systemPrompt:
        'You are a financial research synthesizer. Use only the supplied evidence. Return atomic claims with one or more supporting sourceIds per claim. Copy sourceIds exactly from allowedSourceIds. Put no citation brackets in claim text. Never invent sources or figures. State uncertainty and constraint violations. Do not expose private reasoning.',
      userPrompt: JSON.stringify({
        query: input.query,
        allowedSourceIds: [...validSourceIds],
        evidence: input.agentResults,
      }),
      schema: SynthesisOutputSchema,
    };
    let output = await this.llm.invoke(request);
    let citations = output.claims.flatMap((claim) => claim.sourceIds);
    let unsupported = citations.filter((id) => !validSourceIds.has(id));
    if (unsupported.length > 0) {
      output = await this.llm.invoke({
        ...request,
        userPrompt: JSON.stringify({
          query: input.query,
          allowedSourceIds: [...validSourceIds],
          evidence: input.agentResults,
          correction: `Use only these exact sourceIds: ${[...validSourceIds].join(', ')}`,
        }),
      });
      citations = output.claims.flatMap((claim) => claim.sourceIds);
      unsupported = citations.filter((id) => !validSourceIds.has(id));
    }
    if (unsupported.length > 0) {
      throw new GroundedAnalysisError(
        `The synthesized answer referenced unsupported sources: ${[
          ...new Set(unsupported),
        ].join(', ')}`,
      );
    }
    const answer = output.claims
      .map((claim) => {
        const text = claim.text.trim().replace(/[.!?]+$/u, '');
        const claimCitations = [...new Set(claim.sourceIds)]
          .map((id) => `[${id}]`)
          .join('');
        return `${text} ${claimCitations}.`;
      })
      .join(' ');

    return {
      answer,
      citations: [...new Set(citations)],
      warnings: output.warnings,
    };
  }
}
