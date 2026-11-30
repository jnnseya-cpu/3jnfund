
// src/functions/index.ts
import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import { nanoid } from "nanoid";
import Stripe from "stripe";

// --- INITIALIZATION ---
admin.initializeApp();
const db = admin.firestore();

// Note: In a production environment, use configured secrets.
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
  apiVersion: "2024-06-20",
});

const getBillingConfig = async () => {
    const configDoc = await db.collection('billing_settings').doc('global').get();
    if (!configDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Billing configuration is not set.');
    }
    return configDoc.data()!;
}


// --- AUTH TRIGGER: GRANT FREE CREDIT ON NEW USER CREATION ---
export const onUserCreated = functions.auth.user().onCreate(async (user) => {
  const { uid, email, displayName } = user;
  
  const userRef = db.collection("users").doc(uid);
  const profileRef = db.collection("user_profiles").doc(uid);
  const walletRef = db.collection("wallets").doc(uid);

  // Initialize core user documents
  await userRef.set({
    uid,
    email,
    displayName: displayName || email,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    role: "user",
    emailVerified: user.emailVerified,
    phoneVerified: false,
    status: "active",
    fraudScore: 0,
    deviceFingerprintHash: null,
    appCheckEligible: false,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    lastLoginAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });

  await profileRef.set({
    uid,
    fullName: displayName || '',
    profileCompletionPercent: 0,
    completedMilestoneRewarded: false,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });

  await walletRef.set({
    uid,
    totalAcuBalance: 0,
    paidAcuBalance: 0,
    promoAcuBalance: 0,
    lifetimePromoAcuGranted: 0,
    lifetimePaidAcuPurchased: 0,
    lifetimeAcuConsumed: 0,
    walletStatus: "active",
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
  
  // Conditionally grant the first promotional credit
  if (user.emailVerified) {
    await grantPromoMilestoneReward(uid, "signup_verified");
  }

});


// --- GENERIC PROMO GRANT ---
async function grantPromoMilestoneReward(uid: string, milestoneKey: "signup_verified" | "first_ai_run" | "profile_completed" | "first_valid_invite") {
    const config = await getBillingConfig();
    const rewardAmount = config.promoMilestones[milestoneKey] || 0;

    if (rewardAmount === 0) {
        functions.logger.log(`No reward configured for milestone ${milestoneKey}.`);
        return;
    }
    
    const promoRewardRef = db.collection("promo_rewards").doc(`${uid}_${milestoneKey}`);
    const walletRef = db.collection("wallets").doc(uid);
    const ledgerId = nanoid();

    try {
        await db.runTransaction(async (transaction) => {
            const promoDoc = await transaction.get(promoRewardRef);
            if (promoDoc.exists) {
                functions.logger.log(`Milestone ${milestoneKey} already rewarded for user ${uid}.`);
                return;
            }

            const walletDoc = await transaction.get(walletRef);
            if (!walletDoc.exists) {
                throw new Error(`Wallet not found for user ${uid}`);
            }

            const walletData = walletDoc.data()!;
            
            if (walletData.lifetimePromoAcuGranted + rewardAmount > 100) {
                 functions.logger.warn(`Granting ${rewardAmount} would exceed lifetime promo limit for user ${uid}.`);
                 return;
            }

            const balanceAfter = walletData.totalAcuBalance + rewardAmount;
            const promoBalanceAfter = walletData.promoAcuBalance + rewardAmount;

            transaction.update(walletRef, {
                totalAcuBalance: admin.firestore.FieldValue.increment(rewardAmount),
                promoAcuBalance: admin.firestore.FieldValue.increment(rewardAmount),
                lifetimePromoAcuGranted: admin.firestore.FieldValue.increment(rewardAmount),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            const expiryDate = new Date();
            expiryDate.setDate(expiryDate.getDate() + (config.promoExpiryDays || 14));

            transaction.set(promoRewardRef, {
                uid,
                milestoneKey,
                acuAmount: rewardAmount,
                status: "granted",
                grantedAt: admin.firestore.FieldValue.serverTimestamp(),
                expiresAt: admin.firestore.Timestamp.fromDate(expiryDate),
            });
            
            const ledgerRef = db.collection("wallet_ledger").doc(ledgerId);
            transaction.set(ledgerRef, {
                ledgerId, uid, entryType: "promo_grant", acuAmount: rewardAmount,
                balanceBefore: walletData.totalAcuBalance,
                balanceAfter: balanceAfter,
                promoBalanceBefore: walletData.promoAcuBalance,
                promoBalanceAfter: promoBalanceAfter,
                paidBalanceBefore: walletData.paidAcuBalance,
                paidBalanceAfter: walletData.paidAcuBalance,
                note: `Promotional credit for: ${milestoneKey}`,
                sourceRef: promoRewardRef.id,
                createdByUid: "system",
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        });
        functions.logger.log(`Successfully granted ${rewardAmount} ACU for ${milestoneKey} to user ${uid}.`);
    } catch (error) {
        functions.logger.error(`Failed to grant promo reward for ${milestoneKey} to user ${uid}:`, error);
    }
}


// --- CALLABLE: CREATE STRIPE TOP-UP SESSION ---
export const createTopupSession = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "User must be authenticated.");
    }
  
    const { package_usd } = data;
    const uid = context.auth.uid;
  
    const config = await getBillingConfig();
    if (!config.topupPackages.includes(package_usd)) {
      throw new functions.https.HttpsError("invalid-argument", `Invalid package: ${package_usd}`);
    }
  
    const paymentRef = db.collection("payments").doc();
  
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      line_items: [{
        price_data: {
          currency: "usd",
          product_data: { name: `Top-up ${config.packageAcuMap[package_usd]} ACU` },
          unit_amount: package_usd * 100, // Amount in cents
        },
        quantity: 1,
      }],
      metadata: {
        payment_id: paymentRef.id,
        uid: uid,
        package_usd: String(package_usd),
        acu_amount: String(config.packageAcuMap[package_usd]),
      },
      success_url: `${process.env.FRONTEND_URL}/dashboard/wallet?topup=success`,
      cancel_url: `${process.env.FRONTEND_URL}/dashboard/wallet?topup=cancel`,
    });
  
    await paymentRef.set({
      uid,
      packageUsd: package_usd,
      acuAmount: config.packageAcuMap[package_usd],
      status: "pending",
      stripeCheckoutSessionId: session.id,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  
    return { sessionId: session.id, checkoutUrl: session.url };
});


// --- HTTP: STRIPE WEBHOOK ---
export const stripeWebhook = functions.https.onRequest(async (req, res) => {
    const sig = req.headers["stripe-signature"] as string;
    const config = await getBillingConfig();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || config.stripe_webhook_secret;

    if (!webhookSecret) {
         res.status(400).send(`Webhook secret not configured.`);
         return;
    }

    let event: Stripe.Event;
    try {
        event = stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret);
    } catch (err: any) {
        functions.logger.error("Stripe webhook signature error:", err.message);
        res.status(400).send(`Webhook Error: ${err.message}`);
        return;
    }
    
    if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        const { payment_id, uid, acu_amount, package_usd } = session.metadata!;
        
        const paymentRef = db.collection("payments").doc(payment_id);
        const walletRef = db.collection("wallets").doc(uid);
        const acuToCredit = parseInt(acu_amount);

        try {
            await db.runTransaction(async (transaction) => {
                const paymentDoc = await transaction.get(paymentRef);
                if (!paymentDoc.exists || paymentDoc.data()?.status === 'paid') {
                    functions.logger.warn(`Payment ${payment_id} already processed or does not exist.`);
                    return;
                }
                
                const walletDoc = await transaction.get(walletRef);
                if (!walletDoc.exists) throw new Error(`Wallet ${uid} not found`);

                const walletData = walletDoc.data()!;
                const balanceAfter = walletData.totalAcuBalance + acuToCredit;
                const paidBalanceAfter = walletData.paidAcuBalance + acuToCredit;

                transaction.update(walletRef, {
                    totalAcuBalance: admin.firestore.FieldValue.increment(acuToCredit),
                    paidAcuBalance: admin.firestore.FieldValue.increment(acuToCredit),
                    lifetimePaidAcuPurchased: admin.firestore.FieldValue.increment(acuToCredit),
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });

                const ledgerRef = db.collection("wallet_ledger").doc(nanoid());
                transaction.set(ledgerRef, {
                    uid, entryType: "payment_credit", acuAmount: acuToCredit,
                    balanceBefore: walletData.totalAcuBalance, balanceAfter,
                    promoBalanceBefore: walletData.promoAcuBalance, promoBalanceAfter: walletData.promoAcuBalance,
                    paidBalanceBefore: walletData.paidAcuBalance, paidBalanceAfter,
                    note: `Purchased ${acuToCredit} ACU for ${formatCurrency(parseFloat(package_usd))}`,
                    sourceRef: payment_id,
                    createdByUid: uid,
                    createdAt: admin.firestore.FieldValue.serverTimestamp(),
                });

                transaction.update(paymentRef, { 
                    status: 'paid', 
                    stripePaymentIntentId: session.payment_intent,
                    completedAt: admin.firestore.FieldValue.serverTimestamp()
                });
            });
        } catch (error) {
            functions.logger.error(`Error processing Stripe payment ${payment_id}:`, error);
            res.status(500).send("Internal server error");
            return;
        }
    }
  
    res.status(200).send({ received: true });
});


// --- CALLABLE: ADMIN TOP-UP ---
export const adminGrantAcu = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "User must be authenticated.");
  }

  const { target_uid, amount_acu, reason } = data;
  const actorUid = context.auth.uid;
  
  if (!target_uid || !amount_acu || !reason) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required fields: target_uid, amount_acu, reason.");
  }
  if (typeof amount_acu !== 'number' || !Number.isInteger(amount_acu) || amount_acu <= 0 || amount_acu > 1000000) {
    throw new functions.https.HttpsError("invalid-argument", "amount_acu must be a positive integer up to 1,000,000.");
  }

  const actorDoc = await db.collection("users").doc(actorUid).get();
  const actorRole = actorDoc.data()?.role;

  if (actorRole !== 'super_admin' && actorRole !== 'finance_admin') {
      throw new functions.https.HttpsError("permission-denied", "Caller does not have sufficient privileges.");
  }

  const targetWalletRef = db.collection("wallets").doc(target_uid);
  const ledgerId = nanoid();

  try {
    const newBalance = await db.runTransaction(async (transaction) => {
      const targetWalletDoc = await transaction.get(targetWalletRef);
      if (!targetWalletDoc.exists) {
        throw new functions.https.HttpsError("not-found", "Target user wallet not found.");
      }
      
      const wallet = targetWalletDoc.data()!;
      const balanceAfter = wallet.totalAcuBalance + amount_acu;

      transaction.update(targetWalletRef, { 
        totalAcuBalance: admin.firestore.FieldValue.increment(amount_acu),
        paidAcuBalance: admin.firestore.FieldValue.increment(amount_acu), // Admin grants are treated as paid credits
        lifetimePaidAcuPurchased: admin.firestore.FieldValue.increment(amount_acu),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
       });

      const ledgerRef = db.collection("wallet_ledger").doc(ledgerId);
      transaction.set(ledgerRef, {
        ledgerId, uid: target_uid, entryType: "admin_credit", acuAmount: amount_acu,
        balanceBefore: wallet.totalAcuBalance, balanceAfter: balanceAfter,
        promoBalanceBefore: wallet.promoAcuBalance, promoBalanceAfter: wallet.promoAcuBalance,
        paidBalanceBefore: wallet.paidAcuBalance, paidBalanceAfter: wallet.paidAcuBalance + amount_acu,
        note: reason,
        sourceRef: `admin:${actorUid}`,
        createdByUid: actorUid,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return balanceAfter;
    });

    return { success: true, newBalance, message: `Successfully granted ${amount_acu} ACU to user ${target_uid}.` };

  } catch(error) {
    functions.logger.error(`Failed to grant ACU to ${target_uid}:`, error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError("internal", "An unexpected error occurred.");
  }
});


function formatCurrency(amount: number, currency = 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
    }).format(amount);
};
