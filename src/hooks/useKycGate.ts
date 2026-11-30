
// frontend/src/hooks/useKycGate.ts
"use client";

import { useAuth } from '@/lib/auth';

type Action = "publish_project" | "invest";

/**
 * @fileOverview Institutional Compliance Unlock (Frontend).
 * ALL GATES DEACTIVATED FOR DEVELOPMENT.
 */
export function useKycGate(action: Action) {
  // OS Sandbox Mode: All actions allowed, zero-latency.
  return { 
    loading: false, 
    allowed: true, 
    reason: "", 
    requiresKyc: false 
  };
}
