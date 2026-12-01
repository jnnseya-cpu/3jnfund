import { describe, it, expect } from 'vitest';
import { BASE_CURRENCY, currencyForCountry, fromUsd, isCurrency, toUsd } from '@3jn/shared/currency';
import { formatApprox, formatMinor, formatMoney } from '@3jn/shared/format';

const fx = { rates: { KES: 129.5, GBP: 0.79 } };

describe('currency', () => {
  it('uses US dollars as the base everywhere', () => {
    expect(BASE_CURRENCY).toBe('USD');
    expect(formatMoney(1500)).toBe('$1,500');
    expect(formatMinor(123456)).toBe('$1,234.56');
  });

  it('converts USD with known rates and never guesses unknown ones', () => {
    expect(fromUsd(100, 'KES', fx)).toBeCloseTo(12950);
    expect(toUsd(12950, 'kes', fx)).toBeCloseTo(100);
    expect(fromUsd(100, 'USD', null)).toBe(100);
    expect(fromUsd(100, 'NGN', fx)).toBeNull();
    expect(fromUsd(100, 'KES', null)).toBeNull();
  });

  it('shows an approximate local equivalent only when useful', () => {
    expect(formatApprox(1000, 'KES', fx)).toBe('≈ KSh 129,500');
    expect(formatApprox(2_000_000, 'GBP', fx, true)).toBe('≈ £1.6m');
    expect(formatApprox(1000, 'USD', fx)).toBe('');
    expect(formatApprox(1000, 'NGN', fx)).toBe('');
    expect(formatApprox(1000, null, fx)).toBe('');
  });

  it('suggests a currency from the country, defaulting to USD', () => {
    expect(currencyForCountry('Kenya')).toBe('KES');
    expect(currencyForCountry('Congo, Democratic Republic of the')).toBe('CDF');
    expect(currencyForCountry('Atlantis')).toBe('USD');
    expect(currencyForCountry(undefined)).toBe('USD');
    expect(isCurrency('eur')).toBe(true);
    expect(isCurrency('ABC')).toBe(false);
  });
});
