export interface ModelAttempt {
  model: string;
  error: string;
}

export interface FallbackExecutionResult<T> {
  result: T;
  modelUsed: string;
  fallbackUsed: boolean;
  attemptedModels: string[];
  attempts: ModelAttempt[];
}

export class FallbackExhaustedError extends Error {
  attempts: ModelAttempt[];

  constructor(attempts: ModelAttempt[]) {
    const summary = attempts.map((a) => `${a.model}: ${a.error}`).join(' | ');
    super(`Semua model pada rantai fallback gagal (${summary})`);
    this.name = 'FallbackExhaustedError';
    this.attempts = attempts;
  }
}

/**
 * Builds an ordered, deduplicated list of candidate models starting with primaryModel
 * followed by any fallbackModels.
 */
export function buildModelChain(
  primaryModel: string,
  fallbackModels: string[] = [],
  defaultModel: string = ''
): string[] {
  const seen = new Set<string>();
  const chain: string[] = [];

  const pushUnique = (raw: string | undefined) => {
    const cleaned = (raw || '').trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    chain.push(cleaned);
  };

  pushUnique(primaryModel);
  for (const fb of fallbackModels) {
    pushUnique(fb);
  }
  if (chain.length === 0 && defaultModel) {
    pushUnique(defaultModel);
  }
  return chain;
}

/**
 * Executes an async operation across an ordered model chain, automatically
 * falling back to subsequent models when an earlier model fails.
 */
export async function executeWithModelFallback<T>(
  models: string[],
  runner: (model: string) => Promise<T>
): Promise<FallbackExecutionResult<T>> {
  if (!models || models.length === 0) {
    throw new Error('Tidak ada model AI yang tersedia untuk dijalankan.');
  }

  const attempts: ModelAttempt[] = [];
  const attemptedModels: string[] = [];

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    attemptedModels.push(model);
    try {
      const result = await runner(model);
      return {
        result,
        modelUsed: model,
        fallbackUsed: i > 0,
        attemptedModels,
        attempts,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      attempts.push({ model, error: message });
    }
  }

  throw new FallbackExhaustedError(attempts);
}
