/**
 * Currencies.
 *
 * Every amount on the platform (targets, investments, fees, payouts,
 * royalties) is held and shown in US dollars. A user may also choose a
 * preferred currency: they then see an approximate local equivalent next to
 * the USD figure, and card payments can be charged in that currency by the
 * payment provider. The USD figure is always the one that counts.
 */
export const BASE_CURRENCY: string = 'USD';

export type CurrencyInfo = { code: string; name: string; symbol: string };

/** Currencies a user can choose. Symbols include a trailing space where the code-like symbol needs one. */
export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British pound', symbol: '£' },
  { code: 'CAD', name: 'Canadian dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian dollar', symbol: 'A$' },
  { code: 'CHF', name: 'Swiss franc', symbol: 'CHF ' },
  { code: 'JPY', name: 'Japanese yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese yuan', symbol: 'CN¥' },
  { code: 'INR', name: 'Indian rupee', symbol: '₹' },
  { code: 'AED', name: 'UAE dirham', symbol: 'AED ' },
  { code: 'SAR', name: 'Saudi riyal', symbol: 'SAR ' },
  { code: 'BRL', name: 'Brazilian real', symbol: 'R$' },
  { code: 'MXN', name: 'Mexican peso', symbol: 'MX$' },
  { code: 'ZAR', name: 'South African rand', symbol: 'R ' },
  { code: 'NGN', name: 'Nigerian naira', symbol: '₦' },
  { code: 'KES', name: 'Kenyan shilling', symbol: 'KSh ' },
  { code: 'GHS', name: 'Ghanaian cedi', symbol: 'GH₵' },
  { code: 'UGX', name: 'Ugandan shilling', symbol: 'USh ' },
  { code: 'TZS', name: 'Tanzanian shilling', symbol: 'TSh ' },
  { code: 'RWF', name: 'Rwandan franc', symbol: 'RF ' },
  { code: 'ETB', name: 'Ethiopian birr', symbol: 'Br ' },
  { code: 'EGP', name: 'Egyptian pound', symbol: 'E£' },
  { code: 'MAD', name: 'Moroccan dirham', symbol: 'MAD ' },
  { code: 'XOF', name: 'West African CFA franc', symbol: 'CFA ' },
  { code: 'XAF', name: 'Central African CFA franc', symbol: 'FCFA ' },
  { code: 'CDF', name: 'Congolese franc', symbol: 'FC ' },
];

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code);
export const isCurrency = (code: string | null | undefined): code is string => !!code && CURRENCY_CODES.includes(code.toUpperCase());
export const currencyInfo = (code: string) => CURRENCIES.find((c) => c.code === code.toUpperCase());
export const currencySymbol = (code: string) => currencyInfo(code)?.symbol ?? `${code.toUpperCase()} `;

/** A sensible first choice from the user's country; they can change it. */
const BY_COUNTRY: Record<string, string> = {
  'United States': 'USD', 'United Kingdom': 'GBP', Canada: 'CAD', Australia: 'AUD', Switzerland: 'CHF', Japan: 'JPY', China: 'CNY',
  India: 'INR', 'United Arab Emirates': 'AED', 'Saudi Arabia': 'SAR', Brazil: 'BRL', Mexico: 'MXN', 'South Africa': 'ZAR',
  Nigeria: 'NGN', Kenya: 'KES', Ghana: 'GHS', Uganda: 'UGX', Tanzania: 'TZS', 'Tanzania, United Republic of': 'TZS', Rwanda: 'RWF',
  Ethiopia: 'ETB', Egypt: 'EGP', Morocco: 'MAD', 'Congo, Democratic Republic of the': 'CDF',
  Senegal: 'XOF', "Côte d'Ivoire": 'XOF', 'Ivory Coast': 'XOF', Mali: 'XOF', 'Burkina Faso': 'XOF', Benin: 'XOF', Togo: 'XOF', Niger: 'XOF',
  Cameroon: 'XAF', Gabon: 'XAF', Chad: 'XAF', 'Central African Republic': 'XAF', Congo: 'XAF', 'Equatorial Guinea': 'XAF',
  Germany: 'EUR', France: 'EUR', Italy: 'EUR', Spain: 'EUR', Netherlands: 'EUR', Belgium: 'EUR', Ireland: 'EUR', Portugal: 'EUR', Austria: 'EUR', Finland: 'EUR', Greece: 'EUR',
};
export const currencyForCountry = (country: string | null | undefined) => (country && BY_COUNTRY[country]) || BASE_CURRENCY;

/** Units of each currency per 1 USD, as published by the backend (`GET /api/v1/fx`). */
export type FxRates = { base: 'USD'; rates: Record<string, number>; updatedAt: string | null; source: string | null };

/** USD → another currency, or null when no rate is known (never guessed). */
export function fromUsd(usd: number, currency: string, fx: Pick<FxRates, 'rates'> | null | undefined): number | null {
  const code = currency.toUpperCase();
  if (code === BASE_CURRENCY) return usd;
  const rate = fx?.rates?.[code];
  return rate && rate > 0 ? usd * rate : null;
}

/** Another currency → USD, or null when no rate is known. */
export function toUsd(amount: number, currency: string, fx: Pick<FxRates, 'rates'> | null | undefined): number | null {
  const code = currency.toUpperCase();
  if (code === BASE_CURRENCY) return amount;
  const rate = fx?.rates?.[code];
  return rate && rate > 0 ? amount / rate : null;
}
