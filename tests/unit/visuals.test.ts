import { describe, expect, it } from 'vitest';
import { cleanVisuals } from '@3jn/shared/visuals';

describe('raise visuals', () => {
  it('keeps every chart when one figure is odd', () => {
    const v = cleanVisuals({
      useOfFunds: [{ label: 'Factory', amountUsd: 600000 }, { label: '', amountUsd: 5 }, { label: 'Machines', amountUsd: '2,750,000' }],
      // Calendar years instead of year 1, 2, 3.
      years: [
        { year: 2028, revenueUsd: 1317000, costsUsd: 2133000, profitUsd: -816000, cashUsd: 1372800 },
        { year: 2027, revenueUsd: 196800, costsUsd: 1312000, profitUsd: -1115200, cashUsd: 1512800 },
      ],
      breakEvenMonth: 18,
      businessFlow: [{ step: 'Bottles returned', detail: 'x'.repeat(900) }, { step: 'Granules sold', detail: 'To manufacturers.' }],
      milestones: [{ month: 12, what: 'All machines live' }, { month: -1, what: 'Raise closes' }],
      scope: { neededUsd: 13_200_000, items: Array.from({ length: 40 }, (_, i) => ({ item: `Part ${i}`, costUsd: 1000 + i })) },
    });
    expect(v).not.toBeNull();
    expect(v!.useOfFunds).toEqual([{ label: 'Factory', amountUsd: 600000 }, { label: 'Machines', amountUsd: 2750000 }]);
    expect(v!.years.map((y) => [y.year, y.revenueUsd])).toEqual([[1, 196800], [2, 1317000]]);
    expect(v!.businessFlow[0].detail).toHaveLength(400);
    expect(v!.milestones.map((m) => m.month)).toEqual([0, 12]);
    expect(v!.scope!.items).toHaveLength(25);
  });

  it('keeps cash unknown when the forecast does not give it, rather than showing zero', () => {
    const v = cleanVisuals({ years: [{ year: 1, revenueUsd: 38400, costsUsd: 50328, profitUsd: -11928 }] });
    expect(v!.years[0].cashUsd).toBeNull();
  });

  it('returns nothing when there is nothing to draw', () => {
    expect(cleanVisuals(null)).toBeNull();
    expect(cleanVisuals({ years: 'soon' })).toBeNull();
  });
});
