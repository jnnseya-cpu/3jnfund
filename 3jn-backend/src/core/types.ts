
// backend/src/core/types.ts

/**
 * @fileOverview Institutional Backend Type Registry (Integer Core V5).
 * Refactored V33: Comprehensive identity fields for signup-level KYC capture.
 */

export type UserRole = 
  | 'PROJECT_OWNER'
  | 'INVESTOR'
  | 'ADMIN'
  | 'SUPER_ADMIN'
  | 'COMPLIANCE_OFFICER'
  | 'SUPPORT'
  | 'ACCOUNTING_OPERATOR';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_REVIEW';
export type ProfileStatus = 'INCOMPLETE' | 'COMPLETE';
export type KycStatus = 'NOT_STARTED' | 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
export type StripeConnectStatus = 'NOT_STARTED' | 'PENDING' | 'COMPLETED' | 'RESTRICTED';

export type DeploymentStatus = 
  | 'DRAFT' 
  | 'SUBMITTED' 
  | 'UNDER_REVIEW' 
  | 'APPROVED' 
  | 'REJECTED' 
  | 'LIVE' 
  | 'FUNDED' 
  | 'CLOSED';

export type InvestmentStatus = 
  | 'CREATED' 
  | 'PAYMENT_PENDING' 
  | 'PAID' 
  | 'HELD' 
  | 'FAILED' 
  | 'REFUNDED' 
  | 'RELEASED';

export type HolderType = 'FOUNDER' | 'INVESTOR';

export type TransactionType = 
  | 'INVESTMENT' 
  | 'PROCESSING_FEE' 
  | 'SUCCESS_FEE' 
  | 'PAYOUT' 
  | 'REFUND';

export type TransactionStatus = 
  | 'PENDING' 
  | 'COMPLETED' 
  | 'FAILED' 
  | 'REFUNDED';

export type KycDocumentType = 'PASSPORT' | 'DRIVING_LICENSE' | 'NATIONAL_ID';

export type AcuTransactionType = 'CREDIT' | 'DEBIT';
export type AcuSourceType = 'TOP_UP' | 'AI_USAGE' | 'ADMIN_ADJUSTMENT';

// --- Identity Nodes ---
export interface User {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  accountStatus: AccountStatus;
  profileStatus: ProfileStatus;
  kycStatus: KycStatus;
  stripeConnectStatus: StripeConnectStatus;
  stripeConnectedAccountId: string | null;
  
  // KYC Telemetry
  phone?: string;
  dob?: string;
  address?: string;
  city?: string;
  zipCode?: string;
  country?: string;
  sourceOfFunds?: string;
  companyName?: string;

  createdAt: any;
  updatedAt: any;
  lastLoginAt: any;
  wallet: {
    totalAcuBalance: number;
    paidAcuBalance: number;
    promoAcuBalance: number;
  };
}

export interface KycApplication {
  kycId: string;
  userId: string;
  userRole: string;
  status: KycStatus;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  address: string;
  country: string;
  documentType: KycDocumentType;
  documentFrontUrl: string;
  documentBackUrl: string;
  proofOfAddressUrl: string;
  selfieUrl: string;
  adminNotes: string | null;
  reviewedBy: string | null;
  submittedAt: any | null;
  reviewedAt: any | null;
  createdAt: any;
  updatedAt: any;
}

export interface Project {
  id: string;
  projectId: string;
  ownerId: string;
  status: DeploymentStatus;
  slug: string;
  title: string;
  shortSummary: string;
  fullDescription: string;
  problemStatement: string;
  solution: string;
  targetMarket: string;
  businessModel: string;
  revenueModel: string;
  traction: string;
  competitiveAdvantage: string;
  useOfFunds: string;
  riskDisclosure: string;
  fundingTarget: number;
  successFeeRate: 0.05;
  platformSuccessFeeAmount: number;
  totalFundingRequestWithFee: number;
  ownerEquityRetained: 51;
  investorEquityPool: 49;
  minimumInvestorEquity: 1;
  maximumInvestorEquity: 15;
  minimumInvestmentAmount: number;
  maximumInvestmentAmount: number;
  campaignPitch: string;
  aiCampaignPitch: string;
  aiReadinessScore: number;
  aiReadinessFindings: string[];
  aiSuggestedOptimisations: string[];
  documents: {
    fileName: string;
    fileUrl: string;
    fileType: string;
    uploadedAt: any;
  }[];
  adminReview: {
    reviewedBy: string | null;
    reviewedAt: any | null;
    decision: 'APPROVED' | 'REJECTED' | null;
    notes: string | null;
  };
  createdAt: any;
  updatedAt: any;
  submittedAt: any | null;
  approvedAt: any | null;
  liveAt: any | null;
  raisedAmount: number;
  investorCount: number;
  raisedEquity: number;
  currency: string;
  imageUrl?: string;
  imageHint?: string;
  type: 'Equity' | 'Royalty' | 'Hybrid';
}

export interface InvestmentNode {
  id: string;
  investmentId: string;
  investorId: string;
  projectId: string;
  projectOwnerId: string;
  investmentAmount: number;
  investorProcessingFeeRate: 0.02;
  investorProcessingFeeAmount: number;
  totalInvestorCharge: number;
  equityPercentagePurchased: number;
  status: InvestmentStatus;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  createdAt: any;
  paidAt: any | null;
  failedAt: any | null;
  refundedAt: any | null;
  releasedAt: any | null;
  project: {
    title: string;
    slug: string;
    type: string;
    imageUrl?: string;
    imageHint?: string;
  };
}

export interface AdminTelemetry {
  totalAum: number;
  commissionRevenue: number;
  activeAssets: number;
  verifiedStakeholders: number;
  pendingKycCount: number;
  pendingProjectCount: number;
  aiProviderCostCents: number;
  acuRevenue: number;
  totalInvestmentVolume: number;
  aiCostToday: number;
  acuConsumedToday: number;
  totalUsers: number;
  totalProjectOwners: number;
  totalInvestors: number;
}
