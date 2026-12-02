'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BASE_CURRENCY, CURRENCIES, isCurrency, type FxRates } from '@3jn/shared/currency';
import { formatApprox } from '@3jn/shared/format';
import { useAuth } from '@/lib/auth/use-auth';
import { apiRequest } from '@/lib/api-client';
import { useT } from '@/lib/i18n';

/**
 * The visitor's preferred currency. Every amount is in USD; this only adds an
 * approximate local equivalent next to USD figures. Signed-in users keep the
 * choice on their account; visitors keep it in this browser.
 */
type CurrencyContextValue = {
  currency: string;
  setCurrency: (code: string) => Promise<void>;
  fx: FxRates | null;
  /** "≈ KSh 129,000" for a USD amount, or '' when not needed or no rate is known. */
  approx: (usd: number, compact?: boolean) => string;
};

const STORAGE_KEY = '3jn.currency';
const CurrencyContext = createContext<CurrencyContextValue | null>(null);

function stored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { user, setUser } = useAuth();
  const [local, setLocal] = useState<string>(BASE_CURRENCY);
  const [fx, setFx] = useState<FxRates | null>(null);

  useEffect(() => {
    const s = stored();
    if (isCurrency(s)) setLocal(s.toUpperCase());
  }, []);

  const currency = (user?.preferredCurrency && isCurrency(user.preferredCurrency) ? user.preferredCurrency : local).toUpperCase();

  useEffect(() => {
    if (currency === BASE_CURRENCY || fx) return;
    let cancelled = false;
    apiRequest<FxRates>('/fx')
      .then((r) => !cancelled && setFx(r))
      .catch(() => undefined); // No rates: equivalents are simply not shown.
    return () => {
      cancelled = true;
    };
  }, [currency, fx]);

  const setCurrency = useCallback(
    async (code: string) => {
      const next = code.toUpperCase();
      if (!isCurrency(next)) return;
      setLocal(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Private mode: the choice lasts for this visit.
      }
      if (user) {
        const res = await apiRequest<{ user: typeof user }>('/user/profile', { method: 'PATCH', body: { preferredCurrency: next } });
        setUser(res.user);
      }
    },
    [user, setUser]
  );

  const value = useMemo<CurrencyContextValue>(
    () => ({ currency, setCurrency, fx, approx: (usd, compact = false) => formatApprox(usd, currency, fx, compact) }),
    [currency, setCurrency, fx]
  );
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

const FALLBACK: CurrencyContextValue = { currency: BASE_CURRENCY, setCurrency: async () => undefined, fx: null, approx: () => '' };

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext) ?? FALLBACK;
}

/** Small muted "≈ local" line for a USD amount; renders nothing when not needed. */
export function Approx({ usd, compact = false, className = '' }: { usd: number; compact?: boolean; className?: string }) {
  const { approx } = useCurrency();
  const text = approx(usd, compact);
  if (!text) return null;
  return (
    <span className={`tnum text-xs font-medium text-[hsl(var(--lux-muted))] ${className}`} title="Approximate. All amounts are in US dollars.">
      {text}
    </span>
  );
}

/** Currency selector. Amounts stay in USD; this changes the equivalents shown. */
export function CurrencyPicker({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const { currency, setCurrency } = useCurrency();
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <label className={`inline-flex items-center gap-2 text-sm ${className}`}>
      {!compact && <span className="text-[hsl(var(--lux-muted))]">{t('Show amounts also in')}</span>}
      <select
        aria-label={t('Preferred currency')}
        value={currency}
        disabled={busy}
        onChange={async (e) => {
          setBusy(true);
          try {
            await setCurrency(e.target.value);
          } finally {
            setBusy(false);
          }
        }}
        // Explicit colours: some page styles give native selects a light background.
        style={{ backgroundColor: 'hsl(var(--lux-ink-2))', color: '#fff', colorScheme: 'dark' }}
        className="h-9 rounded-full border hairline px-3 text-sm font-semibold"
      >
        {CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {compact ? c.code : `${c.code} · ${c.name}`}
          </option>
        ))}
      </select>
    </label>
  );
}
