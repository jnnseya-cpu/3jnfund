import * as admin from 'firebase-admin';
import * as crypto from 'crypto';

/**
 * @fileOverview Institutional AI Intelligence Ledger Node.
 * Implements the mandatory aiRequests schema for forensic tracking.
 */

export interface AiAuditPayload {
  requestId: string;
  uid: string;
  feature: string;
  provider: string;
  model: string;
  prompt: string;
  inputTokens: number;
  outputTokens: number;
  providerCost: number;
  acuCharged: number;
  status: 'SUCCESS' | 'FAILED';
  errorMessage?: string | null;
}

/**
 * Generates a SHA-256 hash of the prompt for forensic tracking without PII bloat.
 */
function generatePromptHash(prompt: string): string {
  return crypto.createHash('sha256').update(prompt).digest('hex');
}

export async function logAiAudit(db: admin.firestore.Firestore, data: AiAuditPayload) {
  const timestamp = admin.firestore.FieldValue.serverTimestamp();
  const promptHash = generatePromptHash(data.prompt);

  // 1. Mandatory aiRequests node (Institutional Schema V21)
  const auditData = {
    requestId: data.requestId,
    userId: data.uid,
    feature: data.feature,
    provider: data.provider,
    model: data.model,
    promptHash,
    inputTokens: data.inputTokens,
    outputTokens: data.outputTokens,
    providerCost: data.providerCost,
    acuCharged: data.acuCharged,
    status: data.status,
    errorMessage: data.errorMessage || null,
    createdAt: timestamp
  };

  await db.collection('aiRequests').doc(data.requestId).set(auditData);

  // 2. Telemetry Optimization: Record provider costs for global oversight
  if (data.status === 'SUCCESS') {
    await db.collection('aiProviderCosts').add({
      ...data,
      promptHash,
      timestamp
    });
  }
}
