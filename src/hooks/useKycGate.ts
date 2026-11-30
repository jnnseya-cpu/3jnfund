'use client';

import { useAuth } from '@/lib/auth';

type Action = 'publish_project' | 'invest';

/**
 * Whether the signed-in user's identity verification allows an action.
 * The API enforces the same rule; this only shapes the UI.
 */
export function useKycGate(action: Action) {
  const { user, loading } = useAuth();
  if (loading) return { loading: true, allowed: false, reason: '', requiresKyc: false };
  if (!user) return { loading: false, allowed: false, reason: 'Please sign in first.', requiresKyc: false };
  const status = user.kycStatus;
  if (status === 'APPROVED') return { loading: false, allowed: true, reason: '', requiresKyc: false };
  const what = action === 'invest' ? 'invest' : 'publish a project';
  const reason =
    status === 'SUBMITTED'
      ? `Your identity is being verified. You can ${what} as soon as it is approved.`
      : status === 'REJECTED'
        ? `Your verification needs another look before you can ${what}.`
        : `Verify your identity to ${what}. It takes about two minutes.`;
  return { loading: false, allowed: false, reason, requiresKyc: status !== 'SUBMITTED' };
}
