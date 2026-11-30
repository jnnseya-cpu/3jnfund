
import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { getServerUser } from '@/lib/server-auth';
import { discoverNiches } from '@/ai/flows/discover-niches';
import { generateReadinessScore } from '@/ai/flows/generate-readiness-score';
import { suggestFundingTerms } from '@/ai/flows/suggest-funding-terms';
import { generateFinancialProjections } from '@/ai/flows/generate-financial-projections';
import { generateCampaignPitch } from '@/ai/flows/generate-campaign-pitch';
import { chatAssistant } from '@/ai/flows/assistant-flow';
import { FieldValue } from 'firebase-admin/firestore';
import type { AcuTransaction, AiStrategicOutput } from '@/lib/types';

/**
 * @fileOverview Institutional Centralized AI Gateway V62.
 * Enforces ACU Monetization, Provider Routing, and Persistent Intelligence Storage.
 * Strictly round all ACU deductions to whole integers.
 */

const FEATURE_FLOWS: Record<string, (input: any) => Promise<unknown>> = {
  NICHE_FINDER: discoverNiches,
  PROJECT_READINESS: generateReadinessScore,
  SUGGEST_TERMS: suggestFundingTerms,
  FINANCIAL_PROJECTIONS: generateFinancialProjections,
  PITCH_GENERATION: generateCampaignPitch,
  CHAT_ASSISTANT: chatAssistant,
};

const ACU_CHARGES: Record<string, number> = {
  NICHE_FINDER: 25,
  PROJECT_READINESS: 50,
  SUGGEST_TERMS: 15,
  FINANCIAL_PROJECTIONS: 100,
  PITCH_GENERATION: 75,
  CHAT_ASSISTANT: 5,
};

export async function POST(req: Request) {
  try {
    const user = await getServerUser();
    if (!user) {
      return NextResponse.json({ error: 'OS_AUTH_REQUIRED' }, { status: 401 });
    }

    const { feature, prompt, context, projectId } = await req.json();
    const flow = FEATURE_FLOWS[feature];

    if (!flow) {
      return NextResponse.json({ error: 'AGENT_NODE_NOT_FOUND' }, { status: 400 });
    }

    const acuToCharge = Math.round(ACU_CHARGES[feature] || 10);
    const currentBalance = Math.round(user.wallet?.totalAcuBalance || 0);

    // 1. ACU Balance Gate
    if (currentBalance < acuToCharge && user.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'INSUFFICIENT_ACU_BALANCE' }, { status: 403 });
    }

    // 2. Authorize Agent Execution
    const requestId = `air_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const input = context || (prompt ? JSON.parse(prompt) : {});
    const result = await flow(input);

    // 3. Atomic Monetization Node (Integer Core) & Intelligence Logging
    const userRef = adminDb.collection('users').doc(user.id);
    const txRef = adminDb.collection('acuTransactions').doc();
    const outputRef = adminDb.collection('aiStrategicOutputs').doc(requestId);

    const timestamp = new Date().toISOString();

    const transactionData: AcuTransaction = {
        userId: user.id,
        toolType: feature,
        projectId: projectId || 'GLOBAL',
        acuCharged: acuToCharge,
        providerCost: 0.05, 
        platformMargin: Math.round((acuToCharge * 0.01) - 0.05),
        transactionType: 'DEBIT',
        createdAt: timestamp
    };

    const strategicOutput: AiStrategicOutput = {
        ownerId: user.id,
        projectId: projectId || 'GLOBAL',
        toolType: feature as any,
        aiOutput: result,
        acuCharged: acuToCharge,
        createdAt: timestamp,
        status: 'SUCCESS'
    };

    await adminDb.runTransaction(async (transaction) => {
        transaction.update(userRef, {
            'wallet.totalAcuBalance': FieldValue.increment(-acuToCharge),
            updatedAt: timestamp
        });
        
        transaction.set(txRef, transactionData);
        transaction.set(outputRef, strategicOutput);
    });

    return NextResponse.json({
      result: JSON.stringify(result),
      acuCharged: acuToCharge,
      requestId
    });

  } catch (err: any) {
    console.error("OS_AI_GATEWAY_FAULT:", err);
    return NextResponse.json({ error: err.message || 'INTELLIGENCE_LAYER_LATENCY' }, { status: 500 });
  }
}
