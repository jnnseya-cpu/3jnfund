
/**
 * @fileOverview Backend Integer Core Protocol.
 */

export function roundToOSStandard(value: number): number {
  if (!value && value !== 0) return 0;
  return Math.round(value);
}
