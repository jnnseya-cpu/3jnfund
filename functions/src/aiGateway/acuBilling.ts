import * as admin from 'firebase-admin';
import { logger } from 'firebase-functions';
import { nanoid } from 'nanoid';

/**
 * @fileOverview Institutional ACU Billing Node (Integer Core).
 * Enforces the 3x markup protocol and handles mandatory acuLedger mutations.
 */

export class AcuBillingEngine {
  private static readonly ACU_GBP_RATE = 100; // 100 ACU = £1
  private static readonly MARKUP_MULTIPLIER = 3;

  /**
   * Calculates user charge in ACUs based on provider cost.
   * Formula: (Cost in GBP * 3) * 100 (converted to ACUs)
   */
  static calculateAcuCharge(costGbp: number): number {
    const rawCharge = costGbp * this.MARKUP_MULTIPLIER * this.ACU_GBP_RATE;
    return Math.max(1, Math.round(rawCharge)); // Minimum 1 ACU
  }

  /**
   * Verifies and debits user wallet with forensic acuLedger entry.
   */
  static async chargeUser(
    uid: string, 
    acuAmount: number, 
    db: admin.firestore.Firestore, 
    feature: string,
    requestId: string
  ) {
    const userRef = db.collection('users').doc(uid);
    const ledgerRef = db.collection('acuLedger').doc();
    const entryId = ledgerRef.id;

    return db.runTransaction(async (transaction) => {
      const userDoc = await transaction.get(userRef);
      if (!userDoc.exists) throw new Error('USER_NODE_NOT_FOUND');
      
      const userData = userDoc.data()!;
      const currentBalance = userData.wallet?.totalAcuBalance || 0;

      if (currentBalance < acuAmount) {
        throw new Error('INSUFFICIENT_ACU_BALANCE');
      }

      const balanceAfter = currentBalance - acuAmount;

      // 1. Synchronize Identity Node Wallet
      transaction.update(userRef, {
        'wallet.totalAcuBalance': admin.firestore.FieldValue.increment(-acuAmount),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // 2. Etch Forensic ACU Ledger (V22 Protocol)
      transaction.set(ledgerRef, {
        entryId,
        userId: uid,
        type: 'DEBIT',
        source: 'AI_USAGE',
        amount: acuAmount,
        balanceAfter,
        relatedAiRequestId: requestId,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });

      logger.log(`OS_COMMERCIAL: Charged ${acuAmount} ACU to user ${uid} for ${feature}. Node: ${entryId}`);
    });
  }
}
