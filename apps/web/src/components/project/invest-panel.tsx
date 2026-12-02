'use client';

import { PayMethodPicker, usePayMethods } from '@/components/pay-method';
import { Approx, useCurrency } from '@/lib/currency';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Loader2, Lock, ShieldCheck } from 'lucide-react';
import type { Project } from '@3jn/shared/types';
import { useAuth } from '@/lib/auth';
import { apiRequest, ApiRequestError } from '@/lib/api-client';
import { formatMoney } from '@/components/charts';
import { cn } from '@/lib/utils';
import { EQUITY_RULES, equityMaxInvestment, equityStakeFor, frequencyLabel, revenueShareFor } from '@3jn/shared/deal-terms';

/** Must match src/server/projects.ts (the server is the source of truth). */
const INVESTOR_FEE_RATE = 0.02;

export function InvestPanel({ project }: { project: Project }) {
  const { user, loading, refreshUser } = useAuth();
  const router = useRouter();
  const cur = project.currency;
  const remaining = Math.max(0, project.fundingTarget - project.raisedAmount);
  // When less than the minimum is left, the exact remainder can still be invested.
  const min = Math.min(project.minimumInvestmentAmount || 1, Math.max(1, remaining));
  const capByRule = project.type === 'Equity' ? equityMaxInvestment(project) : Infinity;
  const max = Math.min(project.maximumInvestmentAmount || remaining, remaining, capByRule);
  const [amount, setAmount] = useState<number>(Math.min(Math.max(min, 500), max || min));
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const fee = Math.round(amount * INVESTOR_FEE_RATE);
  const ownership = project.type === 'Equity' ? equityStakeFor(amount || 0, project) : 0;
  const revenueShare = project.type === 'Royalty' ? revenueShareFor(amount || 0, project) : 0;
  const maxBack = project.type === 'Royalty' ? Math.round((amount || 0) * project.royaltyRepaymentCap) : 0;
  const quick = useMemo(() => [...new Set([min, 250, 500, 1000, 5000].filter((v) => v >= min && v <= max))].slice(0, 4), [min, max]);

  const tooLow = amount < min;
  const tooHigh = amount > max;
  const open = project.status === 'LIVE' && remaining > 0;
  const isOwner = user?.id === project.ownerId;

  const pay = usePayMethods();

  async function invest() {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ checkoutUrl?: string; status: string }>('/investments', {
        method: 'POST',
        body: { projectId: project.id, amount, acceptRisk: true, method: pay.method },
      });
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl; // Card or mobile-money checkout
        return;
      }
      setDone(true);
      await refreshUser();
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiRequestError || e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="panel p-6 text-center">
        <CheckCircle2 size={44} className="mx-auto text-[#0aac23]" />
        <h3 className="font-display mt-4 text-2xl">You're in.</h3>
        <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">Your investment of {formatMoney(amount, cur)} in {project.title} is confirmed. You'll find it in your portfolio.</p>
        <Link href="/dashboard/portfolio" className="btn-gold mt-6 w-full justify-center">View my portfolio <ArrowRight size={16} /></Link>
      </div>
    );
  }

  return (
    <div className="panel p-6">
      <h3 className="text-lg font-bold">{open ? 'Invest in this opportunity' : project.status === 'FUNDED' ? 'Fully funded' : 'Not open for investment'}</h3>

      {!open ? (
        <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">This raise is no longer accepting investments. Browse other open opportunities.</p>
      ) : (
        <>
          <label htmlFor="amount" className="mt-5 block text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">Amount ({cur})</label>
          <input
            id="amount"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            value={Number.isFinite(amount) ? amount : ''}
            onChange={(e) => setAmount(Math.floor(Number(e.target.value)))}
            className="field tnum mt-2 w-full !h-14 !text-2xl !font-extrabold"
          />
          <Approx usd={amount || 0} className="mt-1.5 block" />
          <div className="mt-3 flex flex-wrap gap-2">
            {quick.map((q) => (
              <button key={q} type="button" onClick={() => setAmount(q)} className="chip !h-8" aria-pressed={amount === q}>{formatMoney(q, cur)}</button>
            ))}
          </div>
          <p className={cn('mt-2 text-xs', tooLow || tooHigh ? 'text-[#ff8a8a]' : 'text-[hsl(var(--lux-faint))]')}>
            Minimum {formatMoney(min, cur)} · maximum {formatMoney(max, cur)}
            {project.type === 'Equity' && max === capByRule && ` (no one investor can own more than ${EQUITY_RULES.singleInvestorMaxPct}%)`}
          </p>

          <dl className="tnum mt-5 space-y-2 border-t hairline pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-[hsl(var(--lux-muted))]">Your investment</dt><dd className="font-semibold">{formatMoney(amount || 0, cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-[hsl(var(--lux-muted))]">Processing fee (2%)</dt><dd className="font-semibold">{formatMoney(fee, cur)}</dd></div>
            <div className="flex justify-between border-t hairline pt-2 text-base"><dt className="font-bold">Total to pay</dt><dd className="text-right font-extrabold">{formatMoney((amount || 0) + fee, cur)}<Approx usd={(amount || 0) + fee} className="block" /></dd></div>
            {ownership > 0 && <div className="flex justify-between text-xs"><dt className="text-[hsl(var(--lux-muted))]">Your share of the company</dt><dd>{ownership.toFixed(3)}%</dd></div>}
            {revenueShare > 0 && (
              <>
                <div className="flex justify-between text-xs"><dt className="text-[hsl(var(--lux-muted))]">Your share of revenue</dt><dd>{revenueShare.toFixed(4)}%</dd></div>
                <div className="flex justify-between text-xs"><dt className="text-[hsl(var(--lux-muted))]">Most you can receive back</dt><dd>{formatMoney(maxBack, cur)} ({project.royaltyRepaymentCap}×)</dd></div>
                <div className="flex justify-between text-xs"><dt className="text-[hsl(var(--lux-muted))]">Paid</dt><dd>{frequencyLabel(project.royaltyPayoutFrequency)}, up to {project.royaltyTermMonths} months</dd></div>
              </>
            )}
          </dl>
          <PayNote method={pay.method} />

          {loading ? (
            <div className="mt-6 flex justify-center"><Loader2 className="animate-spin" /></div>
          ) : !user ? (
            <Link href={`/login?next=${encodeURIComponent(`/projects/${project.slug}`)}`} className="btn-gold mt-6 w-full justify-center"><Lock size={16} /> Sign in to invest</Link>
          ) : isOwner ? (
            <p className="mt-6 rounded-xl bg-white/[0.05] p-3 text-sm text-[hsl(var(--lux-muted))]">This is your project, so you can't invest in it.</p>
          ) : user.kycStatus !== 'APPROVED' ? (
            <div className="mt-6 rounded-xl border border-[#d28e05]/40 bg-[#d28e05]/[0.08] p-4 text-sm">
              <p className="font-semibold text-[#f2b84b]">{user.kycStatus === 'SUBMITTED' ? 'Your identity is being verified' : 'Verify your identity to invest'}</p>
              <p className="mt-1 text-[hsl(var(--lux-muted))]">{user.kycStatus === 'SUBMITTED' ? 'This usually takes minutes. We will notify you.' : 'It takes about two minutes: a photo ID and a selfie.'}</p>
              {user.kycStatus !== 'SUBMITTED' && <Link href="/kyc" className="btn-gold mt-3 !h-10 w-full justify-center">Verify my identity</Link>}
            </div>
          ) : (
            <>
              <PayMethodPicker methods={pay.methods} value={pay.method} onChange={pay.setMethod} className="mt-6" />
              <label className="mt-6 flex items-start gap-3 text-xs leading-relaxed text-[hsl(var(--lux-muted))]">
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#d9c99f]" />
                <span>I understand this investment is high risk and illiquid, I could lose all of it, and I have read the <Link href="/risks" className="text-[#d9c99f] underline">risk warning</Link> and the risk assessment on this page.</span>
              </label>
              {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{error}</p>}
              <button onClick={invest} disabled={busy || !accepted || tooLow || tooHigh || !amount} className="btn-gold mt-4 w-full justify-center disabled:opacity-40">
                {busy ? <Loader2 size={16} className="animate-spin" /> : <>Invest {formatMoney((amount || 0) + fee, cur)} <ArrowRight size={16} /></>}
              </button>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[hsl(var(--lux-faint))]"><ShieldCheck size={13} /> {pay.method === 'bitripay' ? 'Secure payment by BitriPay' : pay.method === 'koda' ? 'Mobile-money payment verified by KODA' : 'Secure payment by Stripe'}</p>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Explains that USD is what counts, and how a card in another currency is charged. */
function PayNote({ method }: { method?: string }) {
  const { currency } = useCurrency();
  if (method && method !== 'card') {
    return <p className="mt-3 text-xs leading-relaxed text-[hsl(var(--lux-faint))]">All investments are in US dollars. You pay the USD total from your mobile-money account; your operator may show its own conversion if your wallet is in another currency.</p>;
  }
  return (
    <p className="mt-3 text-xs leading-relaxed text-[hsl(var(--lux-faint))]">
      All investments are in US dollars.
      {currency !== 'USD' && ` Where your card supports it, checkout can charge you in ${currency} at the payment provider's rate; your investment is recorded in USD. Local amounts shown here are approximate.`}
    </p>
  );
}
