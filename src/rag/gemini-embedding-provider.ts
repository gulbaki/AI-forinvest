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

// BatchEmbedContentsRequest allows at most 100 texts per request.
const MAX_TEXTS_PER_REQUEST = 100;

export class GeminiEmbeddingProvider implements EmbeddingPort {
  constructor(
    private readonly client: EmbeddingClient,
    private readonly model: string,
  ) {}

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const embeddings: number[][] = [];

    for (
      let start = 0;
      start < texts.length;
      start += MAX_TEXTS_PER_REQUEST
    ) {
      embeddings.push(
        ...(await this.embed(
          texts.slice(start, start + MAX_TEXTS_PER_REQUEST),
          'RETRIEVAL_DOCUMENT',
        )),
      );
    }

    return embeddings;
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
