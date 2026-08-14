import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { ChatGoogle } from '@langchain/google';

import { LangChainStructuredLlm } from './langchain-structured-llm.js';

export interface GeminiModelEnvironment {
  GEMINI_API_KEY: string;
  GEMINI_MODEL: string;
}

export interface GeminiModelConfig {
  apiKey: string;
  model: string;
  temperature: number;
  maxRetries: number;
}

export type GeminiChatModelFactory = (
  config: GeminiModelConfig,
) => BaseChatModel;

const createChatGoogle: GeminiChatModelFactory = (config) =>
  new ChatGoogle(config);

export function createGeminiStructuredLlm(
  environment: GeminiModelEnvironment,
  modelFactory: GeminiChatModelFactory = createChatGoogle,
): LangChainStructuredLlm {
  const model = modelFactory({
    apiKey: environment.GEMINI_API_KEY,
    model: environment.GEMINI_MODEL,
    temperature: 0,
    maxRetries: 0,
  });

  return new LangChainStructuredLlm(model);
}
