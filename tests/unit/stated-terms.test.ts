import { describe, it, expect } from 'vitest';
import { parseStatedTerms } from '../../packages/shared/src/parse-figures';

describe('parseStatedTerms: what the founder says they are raising', () => {
  it('reads the amount, deal type and stake from a summary', () => {
    expect(
      parseStatedTerms('C-Recycle is building a plastic recycling business in Kinshasa, DRC. Reverse vending machines refund bottle deposits, and C-Recycle turns the collected plastic into pellets and finished goods. The company seeks US$2 million for a 15% equity stake.'),
    ).toEqual({ amount: 2_000_000, fundingType: 'Equity', equityPct: 15 });
  });
  it('handles other ways of writing it', () => {
    expect(parseStatedTerms('We are raising $250k in exchange for 10% of the company.')).toEqual({ amount: 250_000, fundingType: 'Equity', equityPct: 10 });
    expect(parseStatedTerms('We need 1,500,000 USD and offer 6% of revenue until investors receive 1.8x.')).toEqual({ amount: 1_500_000, fundingType: 'Royalty', revenueSharePct: 6 });
    expect(parseStatedTerms('Nous cherchons 2,5 millions de dollars pour 20 % du capital.')).toMatchObject({ amount: 2_500_000, fundingType: 'Equity', equityPct: 20 });
    expect(parseStatedTerms('Raising USD 750 000 for a 12.5% stake.')).toEqual({ amount: 750_000, fundingType: 'Equity', equityPct: 12.5 });
  });
  it('prefers the amount being raised over other figures', () => {
    expect(parseStatedTerms('Revenue reached $400k last year. We seek $1.2m for an 8% stake.').amount).toBe(1_200_000);
  });
  it('returns nothing it cannot read clearly', () => {
    expect(parseStatedTerms('A solar business in Nairobi selling home kits to families.')).toEqual({});
    expect(parseStatedTerms('Sales were $100k in 2024 and $300k in 2025.').amount).toBeUndefined();
  });
});
