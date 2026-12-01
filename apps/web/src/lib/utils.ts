
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

/**
 * @fileOverview Standardised OS Financial Utilities (Integer Core V12).
 * Enforces strict 0-decimal formatting and whole-number rounding.
 * Centralised logic for Sovereignty and Fee Protocols.
 */

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getInitials(name: string) {
  if (!name) return '??';
  const names = name.split(' ');
  if (names.length > 1) {
    return `${names[0][0]}${names[names.length - 1][0]}`;
  }
  return name.substring(0, 2).toUpperCase();
}

/**
 * Rounds a number to the nearest whole integer (Integer Sovereignty Standard).
 */
export function roundToOSStandard(value: number): number {
  if (!value && value !== 0) return 0;
  return Math.round(value);
}

/**
 * Calculates the Institutional Capital Breakdown for a Project Owner.
 * Formula: Base Request + 5% Success Fee = Public Target Node.
 */
export function calculateProjectFundingNode(requestAmount: number) {
    const principal = roundToOSStandard(requestAmount);
    const successFee = roundToOSStandard(principal * 0.05);
    const publicTarget = principal + successFee;
    return { principal, successFee, publicTarget };
}

/**
 * Calculates the Investor Commitment Node.
 * Formula: Principal + 2% Processing Fee = Total Commitment Node.
 */
export function calculateInvestorCommitmentNode(amount: number) {
    const principal = roundToOSStandard(amount);
    const processingFee = roundToOSStandard(principal * 0.02);
    const totalCommitment = principal + processingFee;
    return { principal, processingFee, totalCommitment };
}

/**
 * Validates the Sovereign Ownership Nodes (Rule 51/49).
 */
export function validateSovereignOwnership(founderPct: number, investorPoolPct: number): boolean {
    return founderPct >= 51 && investorPoolPct <= 49 && (Math.round(founderPct + investorPoolPct) === 100);
}

/**
 * Formats currency with strict 0-decimal precision for institutional clarity.
 */
export function formatCurrency(amount: number, currency = 'USD'): string {
  const numericAmount = typeof amount === 'string' ? parseFloat(amount) : amount;
  const roundedAmount = Math.round(numericAmount || 0);
  
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(roundedAmount);
}
