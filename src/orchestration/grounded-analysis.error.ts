export class GroundedAnalysisError extends Error {
  override readonly name = 'GroundedAnalysisError';

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
  }
}
