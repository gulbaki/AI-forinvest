import type { SourceReference } from './source-reference.js';

export interface AgentResult {
  summary: string;
  sources: SourceReference[];
  warnings: string[];
}
