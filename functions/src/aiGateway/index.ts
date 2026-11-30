import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { routeAiRequest } from './router';
import { normalizeResponse } from './responseNormalizer';
import { calculateProviderCost } from './costCalculator';
import { AcuBillingEngine } from './acuBilling';
import { logAiAudit } from './audit';

/**
 * @fileOverview Intelligence OS AI Gateway Controller.
 * Refactored for Forensic Audit Cycle V22 (ACU Ledger Sync).
 */

export const callAIGateway = functions.https.onCall(async (request, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'OS_AUTH_REQUIRED');
  }

  const { feature, prompt } = request;
  const uid = context.auth.uid;
  const db = admin.firestore();
  const requestId = `air_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  let providerResult: any = null;

  try {
    // 1. Execute Request via Router
    providerResult = await routeAiRequest(feature, prompt);

    // 2. Response Normalization
    const cleanResponse = normalizeResponse(providerResult);

    // 3. Commercial Protocol (Costs & Billing)
    const costGbp = calculateProviderCost(providerResult.model, providerResult.usage.inputTokens, providerResult.usage.outputTokens);
    const acuCharge = AcuBillingEngine.calculateAcuCharge(costGbp);

    // 4. Atomic Wallet Debit & ACU Ledger Entry
    await AcuBillingEngine.chargeUser(uid, acuCharge, db, feature, requestId);

    // 5. Forensic Audit Log (Success State)
    await logAiAudit(db, {
      requestId,
      uid,
      feature,
      provider: providerResult.provider,
      model: providerResult.model,
      prompt,
      inputTokens: providerResult.usage.inputTokens,
      outputTokens: providerResult.usage.outputTokens,
      providerCost: costGbp,
      acuCharged: acuCharge,
      status: 'SUCCESS'
    });

    // 6. Return Clean Node
    return {
      result: cleanResponse.message,
      acuCharged: acuCharge,
      requestId
    };

  } catch (err: any) {
    functions.logger.error("OS_AI_GATEWAY_FAULT:", err);

    // Forensic Audit Log (Failure State)
    await logAiAudit(db, {
      requestId,
      uid,
      feature,
      provider: providerResult?.provider || 'OS_ROUTER',
      model: providerResult?.model || 'OS_UNKNOWN',
      prompt,
      inputTokens: providerResult?.usage?.inputTokens || 0,
      outputTokens: providerResult?.usage?.outputTokens || 0,
      providerCost: 0,
      acuCharged: 0,
      status: 'FAILED',
      errorMessage: err.message
    });

    throw new functions.https.HttpsError('internal', err.message || 'INTELLIGENCE_LAYER_LATENCY');
  }
});
