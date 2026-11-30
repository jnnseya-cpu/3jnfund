
'use server';
/**
 * @fileOverview A deterministic AI agent to automatically approve or reject platform actions.
 *
 * - autoApprover - A function that decides whether to approve, reject, or escalate an action.
 * - AutoApproverInput - The input type for the function.
 * - AutoApproverOutput - The return type for the function.
 */

import { ai } from '@/ai/genkit';
import { AutoApproverInputSchema, AutoApproverOutputSchema, type AutoApproverInput, type AutoApproverOutput } from '@/lib/types';
export type { AutoApproverInput, AutoApproverOutput };

export async function autoApprover(input: AutoApproverInput): Promise<AutoApproverOutput> {
  return autoApproverFlow(input);
}

const autoApproverFlow = ai.defineFlow(
  {
    name: 'autoApproverFlow',
    inputSchema: AutoApproverInputSchema,
    outputSchema: AutoApproverOutputSchema,
  },
  async (input): Promise<AutoApproverOutput> => {
    const { user, entity, type } = input;

    // Rule 2: Reject automatically if any red flags are present
    if (user.riskTier === 'high' || user.riskScore >= 60 || user.riskFlags.length > 0 || user.kycStatus === 'failed') {
      let reason = 'High risk score or red flags.';
      if (user.kycStatus === 'failed') reason = 'User KYC status is failed.';
      if (user.riskTier === 'high') reason = 'User risk tier is high.';
      
      return {
        decision: 'reject',
        reason: reason,
        requiresManualReview: false,
      };
    }

    // Rule for payouts
    if (type === 'payout' && user.payoutBlocked) {
        return {
            decision: 'reject',
            reason: 'Payouts are blocked for this user.',
            requiresManualReview: true,
        };
    }

    // Rule 1: Approve automatically if all green-light conditions are met
    const allGreen =
      (user.riskTier === 'low' || user.riskTier === 'medium') &&
      user.riskFlags.length === 0 &&
      user.riskScore < 60 &&
      user.kycStatus === 'passed' &&
      (user.fallbackKycStatus === 'approved' || user.fallbackKycStatus === 'not_required') &&
      (type !== 'payout' || !user.payoutBlocked);

    if (allGreen) {
      return {
        decision: 'approve',
        reason: 'All automated checks passed.',
        requiresManualReview: false,
      };
    }

    // Rule 3: Escalate for human review if uncertain
    let escalationReason = 'Mixed signals require human review.';
    if (user.fallbackKycStatus === 'pending') {
        escalationReason = 'Fallback KYC is pending review.';
    } else if (user.kycStatus === 'pending') {
        escalationReason = 'KYC status is pending.';
    }

    return {
      decision: 'escalate',
      reason: escalationReason,
      requiresManualReview: true,
    };
  }
);
