import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

import type {
  StructuredLlmPort,
  StructuredLlmRequest,
} from './structured-llm.port.js';

export class LangChainStructuredLlm implements StructuredLlmPort {
  constructor(private readonly model: BaseChatModel) {}

  async invoke<T extends Record<string, unknown>>(
    request: StructuredLlmRequest<T>,
  ): Promise<T> {
    const runnable = this.model.withStructuredOutput<T>(request.schema, {
      name: request.runName,
    });
    const output = await runnable.invoke(
      [
        new SystemMessage(request.systemPrompt),
        new HumanMessage(request.userPrompt),
      ],
      { runName: request.runName },
    );

    return request.schema.parse(output);
  }
}
