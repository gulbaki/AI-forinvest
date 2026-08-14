import { GoogleGenAI } from '@google/genai';

import type { EmbeddingPort } from './embedding.port.js';

interface EmbedContentRequest {
  model: string;
  contents: string[];
  config: { taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' };
}

export interface EmbeddingClient {
  models: {
    embedContent(request: EmbedContentRequest): Promise<{
      embeddings?: Array<{ values?: number[] }>;
    }>;
  };
}

export interface GeminiEmbeddingEnvironment {
  GEMINI_API_KEY: string;
  GEMINI_EMBEDDING_MODEL: string;
}

export type GeminiEmbeddingClientFactory = (options: {
  apiKey: string;
}) => EmbeddingClient;

const createGoogleGenAiClient: GeminiEmbeddingClientFactory = (options) => {
  const client = new GoogleGenAI(options);

  return {
    models: {
      embedContent: (request) => client.models.embedContent(request),
    },
  };
};

export function createGeminiEmbeddingProvider(
  environment: GeminiEmbeddingEnvironment,
  clientFactory: GeminiEmbeddingClientFactory = createGoogleGenAiClient,
): GeminiEmbeddingProvider {
  return new GeminiEmbeddingProvider(
    clientFactory({ apiKey: environment.GEMINI_API_KEY }),
    environment.GEMINI_EMBEDDING_MODEL,
  );
}

export class GeminiEmbeddingProvider implements EmbeddingPort {
  constructor(
    private readonly client: EmbeddingClient,
    private readonly model: string,
  ) {}

  embedDocuments(texts: string[]): Promise<number[][]> {
    return this.embed(texts, 'RETRIEVAL_DOCUMENT');
  }

  async embedQuery(text: string): Promise<number[]> {
    const [embedding] = await this.embed([text], 'RETRIEVAL_QUERY');

    if (embedding === undefined) {
      throw new Error('Gemini returned an invalid embedding response');
    }

    return embedding;
  }

  private async embed(
    texts: string[],
    taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
  ): Promise<number[][]> {
    const response = await this.client.models.embedContent({
      model: this.model,
      contents: texts,
      config: { taskType },
    });
    const embeddings = response.embeddings?.map((item) => item.values);

    if (
      embeddings === undefined ||
      embeddings.length !== texts.length ||
      embeddings.some((embedding) => embedding === undefined)
    ) {
      throw new Error('Gemini returned an invalid embedding response');
    }

    return embeddings as number[][];
  }
}
