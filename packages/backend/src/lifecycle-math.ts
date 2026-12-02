import { SUCCESS_FEE_RATE } from './projects';

/** Founder payout: the platform keeps raised x 0.05 / 1.05 (the success fee is built into the target). */
export function payoutSplit(raised: number) {
  const successFee = Math.round((raised * SUCCESS_FEE_RATE) / (1 + SUCCESS_FEE_RATE));
  return { gross: raised, successFee, net: raised - successFee };
}
