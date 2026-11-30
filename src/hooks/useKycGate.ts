
// frontend/src/hooks/useKycGate.ts
"use client";

import { useAuth } from '@/firebase';
import type { User as AppUser } from '@/lib/types';


type Action = "publish_project" | "invest";

const BYPASS_AUTH = process.env.NEXT_PUBLIC_BYPASS_AUTH === 'true';

export function useKycGate(action: Action) {
  const { user, loading } = useAuth();
  
  if (BYPASS_AUTH) {
    return { loading: false, allowed: true, reason: "", requiresKyc: false };
  }

  if (loading) {
    return { loading: true, allowed: false, reason: "Verifying user status...", requiresKyc: false };
  }

  if (!user) {
    return {
      loading: false,
      allowed: false,
      reason: "You must be logged in to perform this action.",
      requiresKyc: false,
    };
  }
  
  const appUser = user as AppUser;
  const kycStatus = appUser.kycStatus;

  if (action === "publish_project" && appUser.role !== "ProjectOwner") {
    return {
      loading: false,
      allowed: false,
      reason: "Only Project Owners can publish projects.",
      requiresKyc: false,
    };
  }

  if (action === "invest" && appUser.role !== "Investor") {
    return {
      loading: false,
      allowed: false,
      reason: "Only Investors can invest in projects.",
      requiresKyc: false,
    };
  }

  if (kycStatus !== "passed") {
    return {
      loading: false,
      allowed: false,
      reason:
        kycStatus === "pending"
          ? "Your identity verification is pending approval."
          : "You must complete and pass KYC before continuing.",
      requiresKyc: true,
    };
  }

  return { loading: false, allowed: true, reason: "", requiresKyc: false };
}
