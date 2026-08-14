export interface RetryOptions {
  maxAttempts: number;
  shouldRetry: (error: unknown) => boolean;
}

export async function runWithRetry<T>(
  operation: () => Promise<T> | T,
  options: RetryOptions,
): Promise<T> {
  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error: unknown) {
      if (attempt === options.maxAttempts || !options.shouldRetry(error)) {
        throw error;
      }
    }
  }

  throw new Error('Retry attempts exhausted');
}
