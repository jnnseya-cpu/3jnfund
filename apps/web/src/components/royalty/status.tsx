import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

/** Plain-English labels for royalty period and payment states. */
export const PERIOD_STATUS: Record<string, { label: string; cls: string; hint: string }> = {
  OPEN: { label: 'Open', cls: 'bg-white/10 text-white/75', hint: 'Period running, or waiting for the founder’s report' },
  OVERDUE: { label: 'Report overdue', cls: 'bg-[#dc3c3d]/20 text-[#ff8a8a]', hint: 'No report by the due date' },
  EVIDENCE_RECEIVED: { label: 'Being checked', cls: 'bg-[#d28e05]/20 text-[#f2b84b]', hint: 'Reported with evidence; independent review in progress' },
  RECONCILED: { label: 'Checked', cls: 'bg-[#d28e05]/20 text-[#f2b84b]', hint: 'Reviewed; waiting for approval' },
  DISPUTED: { label: 'Needs changes', cls: 'bg-[#e76624]/20 text-[#f18a59]', hint: 'A reviewer asked the founder to fix the report' },
  PAYABLE: { label: 'Payment due', cls: 'bg-[#338ced]/20 text-[#d9c99f]', hint: 'Approved; the founder must pay investors' },
  PAYING: { label: 'Paying investors', cls: 'bg-[#338ced]/20 text-[#d9c99f]', hint: 'Funds received; sending to investors' },
  SETTLED: { label: 'Settled', cls: 'bg-[#0aac23]/20 text-[#53c556]', hint: 'Everyone has been paid' },
  NOT_REQUIRED: { label: 'Not required', cls: 'bg-white/5 text-white/50', hint: 'Contract finished before this period' },
};

export const PAYMENT_STATUS: Record<string, { label: string; cls: string }> = {
  PAID: { label: 'Paid', cls: 'text-[#53c556]' },
  PENDING: { label: 'Sending', cls: 'text-[#d9c99f]' },
  WAITING_FOR_ACCOUNT: { label: 'Connect your bank to receive', cls: 'text-[#f2b84b]' },
  FAILED: { label: 'Retrying', cls: 'text-[#f2b84b]' },
  CARRIED_FORWARD: { label: 'Carried forward (under $1)', cls: 'text-white/60' },
  ROLLED_FORWARD: { label: 'Added to a later payment', cls: 'text-white/60' },
  NIL: { label: 'Nothing due', cls: 'text-white/50' },
};

export function PeriodStatus({ status }: { status: string }) {
  const t = useT();
  const m = PERIOD_STATUS[status] ?? { label: status, cls: 'bg-white/10', hint: '' };
  return <span title={m.hint ? t(m.hint) : undefined} className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold', m.cls)}>{t(m.label)}</span>;
}

/** Pass the page locale (`fr-FR` or `en-GB`) to show the date in the visitor's language. */
export const fmtDate = (iso: string | null | undefined, locale = 'en-GB') => (iso ? new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
