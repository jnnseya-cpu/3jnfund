/**
 * @fileOverview Strategic Commercial Agent (Integer Protocol).
 * Enforces the Dynamic 5x-10x ACU Monetization Protocol with zero decimals.
 */

export type ValueComplexity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export class StrategicCommercialAgent {
  private static readonly ACU_USD_RATE = 100; // 100 ACU = $1 node

  /**
   * Evaluates a task and returns a strategic multiplier based on complexity and value impact.
   */
  static getMultiplier(complexity: ValueComplexity): number {
    switch (complexity) {
      case 'LOW': return 5;
      case 'MEDIUM': return 7;
      case 'HIGH': return 9;
      case 'CRITICAL': return 10;
      default: return 5;
    }
  }

  /**
   * Performs a Commercial Run to calculate the final ACU debit.
   * user_charge = actual_cost * multiplier (5-10x)
   */
  static performCommercialRun(actualCostUsd: number, complexity: ValueComplexity = 'MEDIUM'): {
    userChargeUsd: number;
    acuDebit: number;
    multiplier: number;
    valueAssessment: string;
  } {
    const multiplier = this.getMultiplier(complexity);
    const rawChargeUsd = actualCostUsd * multiplier;
    
    // Enforce Integer Sovereignty Protocol (Round to nearest whole USD/ACU)
    const userChargeUsd = Math.round(rawChargeUsd);
    const acuDebit = userChargeUsd * this.ACU_USD_RATE;

    const valueAssessment = multiplier > 8 
        ? "CRITICAL_ALPHA: High value impact detected. Complexity weighting applied."
        : "OPERATIONAL_SYNC: Standard strategic multiplier applied.";

    return {
      userChargeUsd,
      acuDebit,
      multiplier,
      valueAssessment
    };
  }
}
