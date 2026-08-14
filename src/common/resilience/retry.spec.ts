import { runWithRetry } from './retry.js';

describe('runWithRetry', () => {
  it('retries one transient failure and returns the successful result', async () => {
    let attempts = 0;

    const result = await runWithRetry(
      () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('temporary');
        }
        return 'ok';
      },
      { maxAttempts: 2, shouldRetry: () => true },
    );

    expect(result).toBe('ok');
    expect(attempts).toBe(2);
  });

  it('does not retry a permanent failure', async () => {
    let attempts = 0;

    await expect(
      runWithRetry(
        () => {
          attempts += 1;
          throw new TypeError('invalid request');
        },
        { maxAttempts: 2, shouldRetry: () => false },
      ),
    ).rejects.toThrow('invalid request');

    expect(attempts).toBe(1);
  });
});
