
// frontend/src/hooks/useKycGate.ts
"use client";

import { useAuth } from '@/firebase';
import type { User as AppUser } from '@/lib/types';


type Action = "publish_project" | "invest";

export function useKycGate(action: Action) {
  const { user, loading } = useAuth();

  // With authentication removed, we always allow the action.
  return { loading: false, allowed: true, reason: "", requiresKyc: false };
}
