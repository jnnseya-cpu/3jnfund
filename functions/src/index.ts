
import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

/**
 * @fileOverview Intelligence OS Backend Core.
 * Hardened for Institutional Production Stabilization.
 */

if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();

// --- TRIGGER: SOVEREIGN IDENTITY INITIALIZATION ---
export const onUserCreated = functions.auth.user().onCreate(async (user) => {
  const { uid, email, displayName } = user;
  const userRef = db.collection("users").doc(uid);
  const profileRef = db.collection("profiles").doc(uid);
  const walletRef = db.collection("wallets").doc(uid); 
  const timestamp = admin.firestore.FieldValue.serverTimestamp();

  const defaultRole = "INVESTOR"; 
  const batch = db.batch();

  batch.set(userRef, {
    uid, id: uid, email: email || '', displayName: displayName || 'Sovereign Node',
    name: displayName || 'Sovereign Node', role: defaultRole,
    accountStatus: "ACTIVE", profileStatus: "INCOMPLETE", kycStatus: "NOT_STARTED",
    stripeConnectStatus: "NOT_STARTED", stripeConnectedAccountId: null,
    createdAt: timestamp, updatedAt: timestamp, lastLoginAt: timestamp,
    wallet: { totalAcuBalance: 100, paidAcuBalance: 0, promoAcuBalance: 100 } // Give 100 Promo ACU initially
  });

  batch.set(profileRef, {
    uid, role: defaultRole, firstName: '', lastName: '', phone: '', country: '',
    city: '', bio: '', avatarUrl: null, coverUrl: null,
    investorType: 'INDIVIDUAL', investmentRangeMin: 0, investmentRangeMax: 0,
    preferredSectors: [], riskAppetite: 'MEDIUM', investmentGoals: [],
    createdAt: timestamp, updatedAt: timestamp,
  });

  batch.set(walletRef, {
    uid, totalAcuBalance: 100, paidAcuBalance: 0, promoAcuBalance: 100,
    updatedAt: timestamp,
  });

  try {
    await batch.commit();
    console.log(`OS_AUTH: Identity nodes initialized for UID: ${uid}`);
  } catch (error) {
    console.error(`OS_AUTH_FAULT: Failed to initialize nodes for UID: ${uid}`, error);
  }
});

// --- AI GATEWAY EXPORT ---
export { callAIGateway } from './aiGateway/index';
