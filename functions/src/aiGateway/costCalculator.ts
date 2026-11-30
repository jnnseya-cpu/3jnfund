
/**
 * @fileOverview AI Provider Cost Telemetry.
 * Maps token usage to actual GBP costs for forensic auditing.
 */

interface ProviderRates {
  inputPer1k: number;
  outputPer1k: number;
}

const RATES: Record<string, ProviderRates> = {
  'gemini-1.5-pro': { inputPer1k: 0.0028, outputPer1k: 0.0084 }, // Estimates in GBP
  'gemini-1.5-flash': { inputPer1k: 0.0001, outputPer1k: 0.0003 },
  'gpt-4o': { inputPer1k: 0.004, outputPer1k: 0.012 },
  'claude-3-5-sonnet': { inputPer1k: 0.0024, outputPer1k: 0.012 }
};

export function calculateProviderCost(model: string, inputTokens: number, outputTokens: number): number {
  const rate = RATES[model] || RATES['gemini-1.5-flash'];
  const inputCost = (inputTokens / 1000) * rate.inputPer1k;
  const outputCost = (outputTokens / 1000) * rate.outputPer1k;
  return inputCost + outputCost;
}
