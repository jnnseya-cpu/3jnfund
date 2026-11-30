
// backend/src/services/project.service.ts
import { adminDb } from '@/core/firebase';
import type { Project } from '@/core/types';
import slugify from 'slugify';

/**
 * Creates a new project document in Firestore and initializes governance guardrails.
 * Enforces the 51/49 Sovereignty Rule.
 */
export async function createProject(
  data: Partial<Project>
): Promise<Project> {
  const slug = slugify(data.title || 'new-asset', { lower: true, strict: true });
  const docRef = adminDb.collection('projects').doc();
  const timestamp = new Date().toISOString();
  
  // --- Institutional Math Engine (Integer Core) ---
  const fundingTarget = Math.round(data.fundingTarget || 0);
  const successFeeRate = 0.05;
  const platformSuccessFeeAmount = Math.round(fundingTarget * successFeeRate);
  const totalFundingRequestWithFee = fundingTarget + platformSuccessFeeAmount;

  const projectData: Project = {
    // Identity nodes
    id: docRef.id,
    ownerId: data.ownerId || '',
    status: 'DRAFT',
    slug,

    // Technical Annex Defaults
    title: data.title || '',
    shortSummary: data.shortSummary || '',
    fullDescription: data.fullDescription || '',
    problemStatement: data.problemStatement || '',
    solution: data.solution || '',
    targetMarket: data.targetMarket || '',
    businessModel: data.businessModel || '',
    revenueModel: data.revenueModel || '',
    useOfFunds: data.useOfFunds || '',
    riskDisclosure: data.riskDisclosure || '',

    // Hardened Financial Nodes
    fundingTarget: totalFundingRequestWithFee, // Public target includes 5% fee
    minimumInvestmentAmount: Math.round(data.minimumInvestmentAmount || 100),
    
    // Sovereignty Guardrails (Mandatory Rule 51/49)
    founderOwnershipRetained: 51,
    investorEquityPool: 49,
    maximumInvestorCap: 15,
    minimumInvestmentPercentage: 1,

    // Intelligence Nodes
    aiReadinessScore: 0,
    campaignPitch: data.campaignPitch || '',
    aiCampaignPitch: '',

    // Denormalized Telemetry
    raisedAmount: 0,
    investorCount: 0,
    currency: data.currency || 'GBP',
    type: data.type || 'Equity',
    
    // Distribution Telemetry
    trafficStats: {
        whatsapp: 0,
        linkedin: 0,
        facebook: 0,
        email: 0,
        direct: 0
    },

    // Lifecycle
    createdAt: timestamp,
    updatedAt: timestamp,
    endDate: data.endDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  } as Project;

  await docRef.set(projectData);

  return projectData;
}

/**
 * Transitions a project to SUBMITTED state.
 * Validates mandatory institutional nodes.
 */
export async function submitProject(projectId: string, userId: string): Promise<void> {
  const projectRef = adminDb.collection('projects').doc(projectId);
  const timestamp = new Date().toISOString();

  await adminDb.runTransaction(async (transaction) => {
    const snap = await transaction.get(projectRef);
    if (!snap.exists) throw new Error("PROJECT_NODE_NOT_FOUND");
    const p = snap.data() as Project;

    // Validate Mandatory Technical Annex Nodes (Rule 36)
    const mandatoryFields = [
      'title', 'shortSummary', 'fullDescription', 'problemStatement', 'solution',
      'targetMarket', 'businessModel', 'revenueModel', 'useOfFunds', 'fundingTarget',
      'minimumInvestmentAmount', 'campaignPitch', 'riskDisclosure'
    ];

    const missing = mandatoryFields.filter(f => !p[f as keyof Project]);
    if (missing.length > 0) throw new Error(`MISSING_MANDATORY_NODES: ${missing.join(', ')}`);

    transaction.update(projectRef, {
      status: 'SUBMITTED',
      updatedAt: timestamp
    });
  });
}
