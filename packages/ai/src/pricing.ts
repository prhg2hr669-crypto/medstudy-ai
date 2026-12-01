/**
 * Price list per million tokens (USD), from the Anthropic pricing page as
 * cached on 2026-11-03 and checked for the cost model on 2026-11-29
 * (docs/COST_TRACKER.md). Cache writes (5-minute TTL) cost 1.25× input;
 * cache reads 0.1× input unless listed. The ledger is an estimate: the
 * invoice is the source of truth.
 */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** Haiku 5.5 charges more above 100K input tokens. */
  longContext?: { thresholdTokens: number; input: number; output: number };
}

export const MODEL_PRICES_USD: Record<string, ModelPrice> = {
  'claude-haiku-5-5': {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite: 0.125,
    longContext: { thresholdTokens: 100_000, input: 0.5, output: 2.5 },
  },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
};

/** Most expensive known price: used for unknown models so the ledger never under-counts. */
const FALLBACK_PRICE: ModelPrice = { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 };

export const DEFAULT_USD_TO_EUR = 0.87;

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export function priceFor(model: string): ModelPrice {
  return MODEL_PRICES_USD[model] ?? FALLBACK_PRICE;
}

export function costUsd(model: string, u: TokenUsage): number {
  const p = priceFor(model);
  const promptTokens = u.inputTokens + (u.cacheReadTokens ?? 0) + (u.cacheWriteTokens ?? 0);
  const long = p.longContext && promptTokens > p.longContext.thresholdTokens ? p.longContext : null;
  const input = long?.input ?? p.input;
  const output = long?.output ?? p.output;
  const scale = input / p.input;
  return (
    (u.inputTokens * input +
      u.outputTokens * output +
      (u.cacheReadTokens ?? 0) * p.cacheRead * scale +
      (u.cacheWriteTokens ?? 0) * p.cacheWrite * scale) /
    1_000_000
  );
}

export function costEur(model: string, u: TokenUsage, usdToEur = DEFAULT_USD_TO_EUR): number {
  return costUsd(model, u) * usdToEur;
}

/** Upper bound for a request before it is sent (all input uncached, full output). */
export function maxCostEur(
  model: string,
  estimatedInputTokens: number,
  maxOutputTokens: number,
  usdToEur = DEFAULT_USD_TO_EUR,
): number {
  return costEur(model, { inputTokens: estimatedInputTokens, outputTokens: maxOutputTokens }, usdToEur);
}

/** Rough token estimate for Italian text (about 3.5 characters per token). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}
