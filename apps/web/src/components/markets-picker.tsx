'use client';

import { MAX_MARKETS, WORLDWIDE } from '@3jn/shared/markets';
import { countries } from '@/lib/countries';
import { useT } from '@/lib/i18n';

/** Where the business sells: up to 5 countries, or worldwide. Used by Start a raise and the Launch Copilot review. */
export function MarketsPicker({ value, onChange, basedIn, selectClassName = 'h-11 w-full rounded-md border-2 bg-transparent px-3 text-sm md:w-80' }: {
  value: string[];
  onChange: (next: string[]) => void;
  basedIn?: string;
  selectClassName?: string;
}) {
  const t = useT();
  const markets = value ?? [];
  const worldwide = markets.includes(WORLDWIDE);
  return (
    <div className="space-y-3">
      <p className="text-xs font-bold">{t('Where the business sells')}</p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={worldwide} onChange={(e) => onChange(e.target.checked ? [WORLDWIDE] : [])} />
        {t('Worldwide')}
      </label>
      {!worldwide && (
        <>
          <div className="flex flex-wrap gap-2">
            {markets.map((m) => (
              <span key={m} className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold">
                {m}
                <button type="button" aria-label={t('Remove {country}', { country: m })} onClick={() => onChange(markets.filter((x) => x !== m))} className="ml-1 opacity-60 hover:opacity-100">×</button>
              </span>
            ))}
            {markets.length === 0 && (
              <span className="text-xs opacity-70">{basedIn ? t('Not chosen yet: investors will see where the business is based ({country}).', { country: basedIn }) : t('Not chosen yet.')}</span>
            )}
          </div>
          {markets.length < MAX_MARKETS ? (
            <select value="" onChange={(e) => e.target.value && onChange([...markets, e.target.value])} className={selectClassName} aria-label={t('Add a country where the business sells')}>
              <option value="">{t('Add a country ({n} of {max})', { n: markets.length, max: MAX_MARKETS })}</option>
              {countries.filter((c) => !markets.includes(c)).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          ) : (
            <p className="text-xs opacity-70">{t('Up to {max} countries. Selling in more? Choose worldwide.', { max: MAX_MARKETS })}</p>
          )}
        </>
      )}
    </div>
  );
}
