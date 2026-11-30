
"use client";

import { useKycGate } from "@/hooks/useKycGate";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Loader2, ShieldCheck, Zap } from 'lucide-react';
import { useAuth } from '@/lib/auth';

/**
 * @fileOverview Strategic Commitment Authorization Node.
 * Hard-gated by the institutional Compliance Agent.
 */

export function InvestButton({ onInvest, disabled = false }: { onInvest: () => void, disabled?: boolean }) {
  const { loading: authLoading } = useAuth();
  const { allowed, reason, requiresKyc, loading: kycLoading } = useKycGate("invest");

  if (authLoading || kycLoading) {
    return (
        <Button disabled className="w-full h-12 rounded-none">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Syncing Compliance Node...
        </Button>
    )
  }

  if (!allowed) {
    return (
      <div className="space-y-4">
        <Button disabled className="w-full h-12 rounded-none opacity-50 bg-slate-200 text-slate-500 border-none">
          Commitment Gated
        </Button>
        <div className="p-3 bg-red-50 border border-red-100 flex items-start gap-3">
            <ShieldCheck size={14} className="text-red-600 mt-0.5 shrink-0" />
            <p className="text-[10px] font-bold uppercase text-red-700 leading-relaxed">{reason}</p>
        </div>
        {requiresKyc && (
          <Button asChild variant="outline" className="w-full h-10 rounded-none text-[10px] font-black uppercase tracking-widest border-2 border-primary/20">
            <Link href="/dashboard/account?tab=verification">Initialize KYC Node</Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <Button 
        onClick={onInvest} 
        disabled={disabled}
        className="w-full h-14 rounded-none bg-primary text-white font-black uppercase text-xs tracking-[0.2em] shadow-xl shadow-primary/20 group overflow-hidden relative"
    >
      <div className="absolute inset-0 bg-white/10 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-500 skew-x-[-20deg]"></div>
      <Zap size={14} className="mr-2" />
      Authorize Commitment
    </Button>
  );
}
