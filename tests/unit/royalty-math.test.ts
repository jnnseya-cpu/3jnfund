import { describe, it, expect } from 'vitest';
import { allocatePeriod, pctString, royaltyQuote, periodBounds, majorToMinor } from '@3jn/shared/royalty-math';
import { equityMaxInvestment, royaltyMaxInvestment, equityStakeFor } from '@3jn/shared/deal-terms';

const T = majorToMinor(10_000);
const holder = (id: string, credited: number, received = 0, carried = 0) => ({
  investorId: id, creditedMinor: majorToMinor(credited), receivedMinor: majorToMinor(received), carriedInMinor: BigInt(carried),
});

describe('royalty quote (spec section 8)', () => {
  it('$100 on $10,000 with a 10% pool buys 1% of the pool and 0.10% of the basis', () => {
    const q = royaltyQuote(majorToMinor(100), T, 1000n);
    expect(pctString(q.poolNumerator, q.poolDenominator)).toBe('1.000000%');
    expect(pctString(q.basisNumerator, q.basisDenominator)).toBe('0.100000%');
  });
  it('$1 buys 0.01% of the pool and 0.001% of the basis', () => {
    const q = royaltyQuote(majorToMinor(1), T, 1000n);
    expect(pctString(q.poolNumerator, q.poolDenominator)).toBe('0.010000%');
    expect(pctString(q.basisNumerator, q.basisDenominator)).toBe('0.001000%');
  });
});

describe('period allocation', () => {
  it('a 10% pool on $20,000 revenue owes the $100 holder $20 gross', () => {
    const r = allocatePeriod({ basisMinor: majorToMinor(20_000), rateBps: 1000n, targetMinor: T, capHundredths: null, holders: [holder('a', 100)], isFinal: false });
    expect(r.poolMinor).toBe(majorToMinor(2_000));
    expect(r.results[0].grossMinor).toBe(majorToMinor(20));
    expect(r.fundingMinor).toBe(majorToMinor(20));
    // The unsold part of the pool stays with the obligor.
    expect(r.residualMinor).toBe(majorToMinor(1_980));
  });
  it('a profit contract with $4,000 profit owes $4; zero profit owes nothing', () => {
    expect(allocatePeriod({ basisMinor: majorToMinor(4_000), rateBps: 1000n, targetMinor: T, capHundredths: null, holders: [holder('a', 100)], isFinal: false }).results[0].grossMinor).toBe(majorToMinor(4));
    const zero = allocatePeriod({ basisMinor: 0n, rateBps: 1000n, targetMinor: T, capHundredths: null, holders: [holder('a', 100)], isFinal: false });
    expect(zero.fundingMinor).toBe(0n);
    expect(zero.results[0].carryForward).toBe(false);
  });
  it('stops at the lifetime cap', () => {
    // 1.5x on $100 = $150 lifetime; $140 already received leaves $10.
    const r = allocatePeriod({ basisMinor: majorToMinor(20_000), rateBps: 1000n, targetMinor: T, capHundredths: 150n, holders: [holder('a', 100, 140)], isFinal: false });
    expect(r.results[0].allocatedMinor).toBe(majorToMinor(10));
    expect(r.results[0].capReached).toBe(true);
    const done = allocatePeriod({ basisMinor: majorToMinor(20_000), rateBps: 1000n, targetMinor: T, capHundredths: 150n, holders: [holder('a', 100, 150)], isFinal: false });
    expect(done.results[0].allocatedMinor).toBe(0n);
  });
  it('carries micro-payments forward, and pays them on the final period', () => {
    // $1 holder, $20,000 revenue, 10% pool -> 20 cents.
    const mid = allocatePeriod({ basisMinor: majorToMinor(20_000), rateBps: 1000n, targetMinor: T, capHundredths: null, holders: [holder('a', 1)], isFinal: false });
    expect(mid.results[0].payableMinor).toBe(20n);
    expect(mid.results[0].carryForward).toBe(true);
    const last = allocatePeriod({ basisMinor: majorToMinor(20_000), rateBps: 1000n, targetMinor: T, capHundredths: null, holders: [holder('a', 1, 0, 60)], isFinal: true });
    expect(last.results[0].payableMinor).toBe(80n);
    expect(last.results[0].carryForward).toBe(false);
  });
  it('rounds every holder down and never allocates more than the pool', () => {
    const holders = Array.from({ length: 7 }, (_, i) => holder(String(i), 1_428.57));
    const r = allocatePeriod({ basisMinor: 333_333n, rateBps: 777n, targetMinor: T, capHundredths: null, holders, isFinal: false });
    expect(r.holdersGrossMinor <= r.poolMinor).toBe(true);
    expect(r.residualMinor >= 0n).toBe(true);
  });
});

describe('concentration limits', () => {
  it('royalty: one person can hold at most 2.5/49 of the pool ($510 on $10,000)', () => {
    expect(royaltyMaxInvestment({ fundingTarget: 10_000 })).toBe(510);
  });
  it('equity: at most 2.5% of the company ($510 on $10,000 for 49%)', () => {
    expect(equityMaxInvestment({ fundingTarget: 10_000, equityOffered: 49 })).toBe(510);
    expect(equityStakeFor(100, { fundingTarget: 10_000, equityOffered: 49 })).toBeCloseTo(0.49, 10);
  });
});

describe('periods', () => {
  it('splits a 12-month quarterly contract into four periods, the last one final', () => {
    const start = new Date('2026-01-31T00:00:00Z');
    const end = new Date('2027-01-31T00:00:00Z');
    const p1 = periodBounds(start, end, 'QUARTERLY', 0);
    expect(p1.end.toISOString().slice(0, 10)).toBe('2026-04-30');
    expect(periodBounds(start, end, 'QUARTERLY', 3).isFinal).toBe(true);
    expect(periodBounds(start, end, 'QUARTERLY', 2).isFinal).toBe(false);
  });
});
