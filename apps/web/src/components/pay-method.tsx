'use client';

import { useEffect, useState } from 'react';
import { CreditCard, Smartphone } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';
import { describeRate, providerFeeFor, PROVIDER_FEE_LABEL, type ProviderFeeRate } from '@3jn/shared/payment-fees';

export type PayMethod = 'card' | 'bitripay' | 'koda';
type Method = { id: PayMethod; label: string; description: string; fee?: ProviderFeeRate };

/** The payment methods switched on for this site (card and/or mobile money). */
export function usePayMethods() {
  const [methods, setMethods] = useState<Method[] | null>(null);
  const [method, setMethod] = useState<PayMethod | undefined>(undefined);
  useEffect(() => {
    apiRequest<{ methods: Method[] }>('/payments/methods')
      .then((r) => {
        setMethods(r.methods);
        setMethod(r.methods[0]?.id);
      })
      .catch(() => setMethods([]));
  }, []);
  const chosen = methods?.find((m) => m.id === method);
  /** The provider's fee for paying `base` with the chosen method (added on top, as at checkout). */
  const feeFor = (base: number) => providerFeeFor(base, chosen?.fee);
  return { methods: methods ?? [], method, setMethod, loading: methods === null, feeFor, feeLabel: method ? PROVIDER_FEE_LABEL[method] : '' };
}

/** "Pay with" choice. Renders nothing when there is only one way to pay. */
export function PayMethodPicker({ methods, value, onChange, className }: { methods: Method[]; value?: PayMethod; onChange: (m: PayMethod) => void; className?: string }) {
  const t = useT();
  if (methods.length < 2) return null;
  return (
    <fieldset className={cn('space-y-2', className)}>
      <legend className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Pay with')}</legend>
      {methods.map((m) => (
        <label key={m.id} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors', value === m.id ? 'border-[#d9c99f] bg-[#d9c99f]/10' : 'hairline hover:border-white/30')}>
          <input type="radio" name="pay-method" value={m.id} checked={value === m.id} onChange={() => onChange(m.id)} className="mt-1" />
          {m.id === 'card' ? <CreditCard size={18} className="mt-0.5 shrink-0 text-[#d9c99f]" /> : <Smartphone size={18} className="mt-0.5 shrink-0 text-[#d9c99f]" />}
          <span>
            <span className="block font-semibold">{t(m.label)}</span>
            <span className="block text-xs text-[hsl(var(--lux-muted))]">{t(m.description)}</span>
            {m.fee && (m.fee.pct > 0 || m.fee.fixed > 0) && <span className="block text-xs text-[hsl(var(--lux-faint))]">{t('Provider fee {rate}, added on top', { rate: describeRate(m.fee) })}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
