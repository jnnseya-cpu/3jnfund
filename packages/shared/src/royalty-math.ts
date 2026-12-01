/**
 * Exact royalty arithmetic (spec section 8). Pure functions, integer minor
 * units (cents) and BigInt throughout, so results never depend on rounding of
 * floating-point percentages. Rounding is always down per holder; the
 * remainder is reported as a residual and is never paid twice.
 *
 *   pool participation   = credited / approved full-close target
 *   effective basis share = participation x pool rate
 *   holder gross          = floor(basis x rate x credited / target)
 */

export const MIN_REMITTANCE_MINOR = 100; // $1: smaller amounts are carried forward (paid on the final period regardless).

/** Percent with up to two decimals (e.g. 6.25) -> basis points of 10,000. */
export const pctToBps = (pct: number) => BigInt(Math.round(pct * 100));
/** Multiple such as 1.5 -> hundredths (150). */
export const multipleToHundredths = (m: number) => BigInt(Math.round(m * 100));
export const majorToMinor = (major: number) => BigInt(Math.round(major * 100));

export type HolderInput = {
  investorId: string;
  /** Principal credited to the raise, in minor units. */
  creditedMinor: bigint;
  /** Everything already allocated to this holder in earlier periods (counts toward the cap). */
  receivedMinor: bigint;
  /** Amounts carried forward from earlier periods and not yet remitted. */
  carriedInMinor: bigint;
};

export type HolderResult = {
  investorId: string;
  grossMinor: bigint; // Before the repayment cap.
  allocatedMinor: bigint; // After the cap: new money the obligor owes this holder for the period.
  payableMinor: bigint; // allocated + carried in.
  carryForward: boolean; // Too small to remit this period.
  capReached: boolean;
};

export function allocatePeriod(input: {
  basisMinor: bigint;
  rateBps: bigint;
  targetMinor: bigint;
  /** Hundredths of principal (150 = 1.5x). null = no lifetime cap. */
  capHundredths: bigint | null;
  holders: HolderInput[];
  isFinal: boolean;
  minRemittanceMinor?: number;
}) {
  const { basisMinor, rateBps, targetMinor, capHundredths, holders, isFinal } = input;
  if (basisMinor < 0n) throw new Error('NEGATIVE_BASIS');
  if (targetMinor <= 0n) throw new Error('INVALID_TARGET');
  const min = BigInt(input.minRemittanceMinor ?? MIN_REMITTANCE_MINOR);
  const poolMinor = (basisMinor * rateBps) / 10_000n;

  let grossTotal = 0n;
  let fundingMinor = 0n;
  const results: HolderResult[] = holders.map((h) => {
    const gross = (basisMinor * rateBps * h.creditedMinor) / (10_000n * targetMinor);
    grossTotal += gross;
    let allocated = gross;
    let capReached = false;
    if (capHundredths !== null) {
      const lifetime = (h.creditedMinor * capHundredths) / 100n;
      const room = lifetime - h.receivedMinor > 0n ? lifetime - h.receivedMinor : 0n;
      if (allocated >= room) {
        allocated = room;
        capReached = true;
      }
    }
    fundingMinor += allocated;
    const payable = allocated + h.carriedInMinor;
    const carryForward = !isFinal && payable > 0n && payable < min;
    return { investorId: h.investorId, grossMinor: gross, allocatedMinor: allocated, payableMinor: payable, carryForward, capReached };
  });

  return {
    poolMinor,
    /** Pool share for holders = sum of gross. The rest belongs to unsold pool or rounding and stays with the obligor. */
    holdersGrossMinor: grossTotal,
    residualMinor: poolMinor - grossTotal,
    /** New money the obligor must fund for this period (after caps). */
    fundingMinor,
    results,
  };
}

/** Exact quote of a royalty stake, as fractions and display strings. */
export function royaltyQuote(creditedMinor: bigint, targetMinor: bigint, rateBps: bigint) {
  return {
    poolNumerator: creditedMinor,
    poolDenominator: targetMinor,
    basisNumerator: creditedMinor * rateBps,
    basisDenominator: targetMinor * 10_000n,
  };
}

/** Formats num/den as a percentage with a fixed number of decimals, rounding down. */
export function pctString(num: bigint, den: bigint, decimals = 6) {
  const scale = 10n ** BigInt(decimals);
  const v = (num * 100n * scale) / den;
  const whole = v / scale;
  const frac = (v % scale).toString().padStart(decimals, '0');
  return `${whole}.${frac}%`;
}

/** Period boundaries: months per period for each frequency. */
export const MONTHS_PER_PERIOD: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, ANNUALLY: 12 };

export function addMonths(d: Date, months: number) {
  const r = new Date(d);
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

/** The n-th period (0-based) of a contract starting at `start`. The last period ends at `end`. */
export function periodBounds(start: Date, end: Date, frequency: string, index: number) {
  const m = MONTHS_PER_PERIOD[frequency] ?? 3;
  const s = addMonths(start, m * index);
  let e = addMonths(start, m * (index + 1));
  if (e > end) e = end;
  return { start: s, end: e, isFinal: e.getTime() >= end.getTime() };
}
