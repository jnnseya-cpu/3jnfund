
import { Response, NextFunction } from 'express';
import { getStripe } from '@/core/stripe';
import { adminDb } from '@/core/firebase';
import * as admin from 'firebase-admin';
import { createAuditLog } from '@/services/audit.service';
import { logHealthEvent } from '@/services/system-health.service';
import { Project, User, InvestmentNode } from '@/core/types';
import { roundToOSStandard } from '../core/utils';

/**
 * @fileOverview Institutional Stripe Gateway & Forensic Ledger Sync.
 * Hardened V36: Finalizes PAID status and Cap Tables with Integer Core math.
 */

export const createConnectedAccount = async (req: any, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const stripe = await getStripe();
        
        const userRef = adminDb.collection('users').doc(user.id);
        const userSnap = await userRef.get();
        const userData = userSnap.data() as User;

        let accountId = userData?.stripeConnectedAccountId;

        if (!accountId) {
            const account = await stripe.accounts.create({
                type: 'express',
                email: user.email,
                capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
            });
            accountId = account.id;
            await userRef.update({ 
                stripeConnectedAccountId: accountId,
                stripeConnectStatus: 'PENDING',
                updatedAt: new Date().toISOString()
            });
        }

        const accountLink = await stripe.accountLinks.create({
            account: accountId,
            refresh_url: `${process.env.FRONTEND_URL}/dashboard/account?tab=payouts&refresh=true`,
            return_url: `${process.env.FRONTEND_URL}/dashboard/account?tab=payouts&onboarding=success`,
            type: 'account_onboarding',
        });

        res.json({ accountId, url: accountLink.url });
    } catch (err) {
        next(err);
    }
};

export const refreshStripeStatus = async (req: any, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const stripe = await getStripe();
        const userRef = adminDb.collection('users').doc(user.id);
        const userSnap = await userRef.get();
        const userData = userSnap.data() as User;

        if (!userData?.stripeConnectedAccountId) {
            return res.status(400).json({ error: 'STRIPE_NODE_MISSING' });
        }

        const account = await stripe.accounts.retrieve(userData.stripeConnectedAccountId);
        const isVerified = account.details_submitted && account.charges_enabled;
        const status = isVerified ? 'COMPLETED' : 'PENDING';

        await userRef.update({ 
            stripeConnectStatus: status,
            updatedAt: new Date().toISOString()
        });

        res.json({ status, accountId: account.id });
    } catch (err) {
        next(err);
    }
};

export const stripeWebhook = async (req: any, res: Response, next: NextFunction) => {
  const stripe = await getStripe();
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig!, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err: any) {
    await logHealthEvent({ category: 'WEBHOOK', status: 'FAILURE', message: `SIG_FAULT: ${err.message}` });
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  const timestamp = new Date();

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as any;
        const { investmentId, projectId, investorId, amount } = session.metadata || {};

        if (investmentId && projectId && investorId) {
          await adminDb.runTransaction(async (transaction) => {
            const investmentRef = adminDb.collection('investments').doc(investmentId);
            const projectRef = adminDb.collection('projects').doc(projectId);
            const pSnap = await transaction.get(projectRef);
            const pData = pSnap.data() as Project;

            const invAmount = roundToOSStandard(parseFloat(amount));
            const equityAlpha = roundToOSStandard((invAmount / (pData.fundingTarget || 1)) * 49);

            // 1. Finalize Capital Ledger
            transaction.update(investmentRef, {
              status: 'PAID',
              paidAt: timestamp,
              updatedAt: timestamp
            });

            // 2. Sync Project Telemetry
            transaction.update(projectRef, {
              raisedAmount: admin.firestore.FieldValue.increment(invAmount),
              investorCount: admin.firestore.FieldValue.increment(1),
              raisedEquity: admin.firestore.FieldValue.increment(equityAlpha),
              updatedAt: timestamp
            });

            // 3. Etch Transaction Node
            const transRef = adminDb.collection('transactions').doc();
            transaction.set(transRef, {
              type: 'INVESTMENT', userId: investorId, projectId,
              amount: invAmount, status: 'COMPLETED',
              createdAt: timestamp
            });
          });

          await createAuditLog({
            actorId: investorId,
            actorRole: 'INVESTOR',
            action: 'PAYMENT_SUCCESS',
            targetCollection: 'investments',
            targetId: investmentId,
            metadata: { amount: parseFloat(amount) }
          });

          await logHealthEvent({ category: 'WEBHOOK', status: 'SUCCESS', metadata: { investmentId } });
        }
        break;
      }
      case 'account.updated': {
          const account = event.data.object as any;
          const isVerified = account.details_submitted && account.charges_enabled;
          const userQuery = await adminDb.collection('users').where('stripeConnectedAccountId', '==', account.id).limit(1).get();
          if (!userQuery.empty) {
              await userQuery.docs[0].ref.update({
                  stripeConnectStatus: isVerified ? 'COMPLETED' : 'PENDING',
                  updatedAt: timestamp
              });
          }
          break;
      }
    }
    res.json({ received: true });
  } catch (err: any) {
    next(err);
  }
};
