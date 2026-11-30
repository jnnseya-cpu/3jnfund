/**
 * @fileOverview Strategic Commercial Agent (Integer Protocol).
 * Enforces the Dynamic 5x-10x ACU Monetization Protocol with zero decimals.
 */

export type ValueComplexity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export class StrategicCommercialAgent {
  private static readonly ACU_GBP_RATE = 100; // 100 ACU = £1 node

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
  static performCommercialRun(actualCostGbp: number, complexity: ValueComplexity = 'MEDIUM'): {
    userChargeGbp: number;
    acuDebit: number;
    multiplier: number;
    valueAssessment: string;
  } {
    const multiplier = this.getMultiplier(complexity);
    const rawChargeGbp = actualCostGbp * multiplier;
    
    // Enforce Integer Sovereignty Protocol (Round to nearest whole GBP/ACU)
    const userChargeGbp = Math.round(rawChargeGbp);
    const acuDebit = userChargeGbp * this.ACU_GBP_RATE;

    const valueAssessment = multiplier > 8 
        ? "CRITICAL_ALPHA: High value impact detected. Complexity weighting applied."
        : "OPERATIONAL_SYNC: Standard strategic multiplier applied.";

    return {
      userChargeGbp,
      acuDebit,
      multiplier,
      valueAssessment
    };
  }
}
