
/**
 * @fileOverview Institutional Type Registry (Integer Core V9).
 * Enhanced for the 7-Step Sovereign Deployment Pipeline and Persistent Data Models.
 */

export type UserRole = 'PROJECT_OWNER' | 'INVESTOR' | 'ADMIN' | 'SUPER_ADMIN' | 'COMPLIANCE_OFFICER' | 'SUPPORT' | 'ACCOUNTING_OPERATOR';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED';
export type KycStatus = 'NOT_STARTED' | 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'passed' | 'failed';
export type StripeConnectStatus = 'NOT_STARTED' | 'PENDING' | 'COMPLETED';
export type DeploymentStatus = 'DRAFT' | 'SUBMITTED' | 'PENDING_REVIEW' | 'LIVE' | 'FUNDED' | 'CLOSED' | 'REJECTED' | 'REVISION_REQUESTED';
export type InvestmentStatus = 'CREATED' | 'PAYMENT_PENDING' | 'PAID' | 'HELD';

export interface User {
  id: string;
  uid: string;
  email: string;
  name: string;
  displayName: string;
  role: UserRole;
  accountStatus: AccountStatus;
  profileStatus: 'INCOMPLETE' | 'COMPLETE';
  kycStatus: KycStatus;
  /** False until the person confirms their email address (needed to submit a raise or invest). */
  emailVerified?: boolean;
  /** True when sign-in also asks for a code from an authenticator app. */
  twoFactorEnabled?: boolean;
  /** Staff accounts must turn on two-step sign-in before they can use staff tools. */
  twoFactorRequired?: boolean;
  stripeConnectStatus: StripeConnectStatus;
  stripeConnectedAccountId: string | null;
  wallet: {
    totalAcuBalance: number;
    paidAcuBalance: number;
    promoAcuBalance: number;
  };
  country?: string;
  /** Currency for local equivalents and card payments; all amounts are USD. */
  preferredCurrency?: string;
  /** en | fr: language of emails and notices. */
  preferredLanguage?: string;
  phone?: string;
  avatarUrl?: string;
  avatarHint?: string;
  bio?: string;
  coverUrl?: string;
  coverImageUrl?: string;
  coverImageHint?: string;
  risk_tolerance?: 'low' | 'medium' | 'high';
}

export type RiskLevel = 'LOWER' | 'MODERATE' | 'HIGH' | 'VERY_HIGH';
export interface ProjectRisk {
  level: RiskLevel;
  score: number;
  summary: string;
  assessedAt: string;
  isSample: boolean;
  dimensions?: { key: string; label: string; score: number; note: string }[];
  keyRisks?: { title: string; severity: string; detail: string; mitigation: string }[];
  strengths?: string[];
  questionsForFounder?: string[];
  /** Research sources behind the assessment. */
  sources?: { title: string; url: string }[];
  /** The AI analyst's own costing of everything the business described, against the money raised. */
  fundingCheck?: { neededUsd: number; raisingUsd: number; coveragePct: number; needs: { item: string; costUsd: number; basis: string }[]; verdict: string } | null;
}

export interface Project {
  /** The raise in the reader's language: translated by AI, being translated, or already in that language. */
  translation?: { lang: string; status: 'READY' | 'PENDING' | 'SAME' | 'FAILED'; from: string | null } | null;
  id: string;
  risk?: ProjectRisk;
  /** Where the founder lives (may differ from where the business is based, `location`). */
  founderCountry?: string;
  /** Where the business sells: up to 5 countries, or ["Worldwide"]. Empty means where it is based. */
  tradingMarkets?: string[];
  /** AI-written search and social-share text (public raise pages). */
  seo?: { title: string; description: string; keywords: string[]; ogTitle: string; ogDescription: string; generatedAt: string } | null;
  ownerId: string;
  ownerName: string;
  status: DeploymentStatus;
  slug: string;
  title: string;
  category: string;
  location: string;
  investmentStage: string;
  shortSummary: string;
  fullDescription: string;
  founderName: string;
  founderProfile: string;
  imageUrl?: string;
  videoUrl?: string;
  documents: { name: string, url: string }[];
  fundingRequestAmount: number;
  platformSuccessFee: number;
  fundingTarget: number;
  useOfFunds: string;
  campaignDurationDays: number;
  minimumFundingThreshold: number;
  founderOwnershipRetained: number;
  investorEquityPool: number;
  equityOffered: number;
  profitShareOffered: number;
  maximumInvestorCap: number;
  minimumInvestmentAmount: number;
  maximumInvestmentAmount: number;
  revenueForecast: string;
  expenseForecast: string;
  profitForecast: string;
  cashFlowForecast: string;
  breakEvenAnalysis: string;
  investorReturnSimulation: string;
  campaignHeadline: string;
  campaignShortPitch: string;
  campaignFullPitch: string;
  investorFaq: string;
  campaignRiskNote: string;
  /** Numbers behind the raise page's charts and workflows, when the AI or the founder provided them. */
  visuals?: import('./visuals').RaiseVisuals | null;
  founderDeclaration: boolean;
  riskDisclosureAccepted: boolean;
  termsAccepted: boolean;
  aiReadinessScore: number;
  /** Niche Finder-style readiness breakdown; founder-fit details only for the founder and staff. */
  readiness?: import('./readiness').Readiness | null;
  raisedAmount: number;
  investorCount: number;
  /** Hidden from the public site by an admin. */
  hidden?: boolean;
  currency: string;
  type: 'Equity' | 'Royalty';
  royaltyRepaymentCap: number;
  royaltyTermMonths: number;
  royaltyPayoutFrequency: string;
  royaltyPayoutBasis: string;
  royaltyGraceDays: number;
  royaltyCommencementMonths: number;
  royaltyStatus: string;
  royaltyStartAt: string | null;
  royaltyEndAt: string | null;
  endDate: string;
  imageHint?: string;
  trafficStats?: {
    whatsapp: number;
    linkedin: number;
    facebook: number;
    email: number;
    direct: number;
  };
}

export interface InvestmentNode {
  id: string;
  investorId: string;
  projectId: string;
  investmentAmount: number;
  equityPercentagePurchased: number;
  status: InvestmentStatus;
  createdAt: string;
  project: {
    title: string;
    type: string;
    imageHint?: string;
    slug: string;
  };
  investorProcessingFeeAmount?: number;
}

export interface IntelligenceResponse {
  situation: string;
  insight: string;
  risk: string;
  recommendation: string;
  nextAction: string;
  owner: string;
  deadline: string | null;
  confidence: 'High' | 'Medium' | 'Low';
}

export interface AdminTelemetry {
  totalInvestmentVolume: number;
  totalUsers: number;
  totalInvestors: number;
  totalProjectOwners: number;
  acuRevenue: number;
  pendingKycCount: number;
  acuConsumedToday: number;
  aiCostToday: number;
}

export interface WalletLedgerEntry {
  ledgerId: string;
  uid: string;
  type: string;
  acuAmount: number;
  balanceAfter: number;
  note?: string | null;
  createdAt: string;
}

export interface ShareAssets {
  whatsapp: string[];
  facebook: string[];
  linkedin: string[];
  email: { subject: string; body: string }[];
  videoScripts: string[];
  headlines: string[];
}

export interface AiRequestNode {
  feature: string;
  status: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  providerCost: number;
  acuCharged: number;
}

export interface SystemHealthLogNode {
  logId: string;
  category: string;
  status: string;
  message?: string;
  latencyMs?: number;
  timestamp: { _seconds: number };
}

export interface GlobalHealthState {
  environment: string;
  deploymentVersion: string;
  lastSuccessfulPayment?: string;
  lastSuccessfulAiRequest?: string;
  lastSuccessfulKycUpload?: string;
}

export interface KycApplication {
  /** Banks linked through Plaid (only when Plaid is on). */
  bankLinks?: BankLink[];
  kycId: string;
  userId: string;
  userRole: string;
  status: KycStatus;
  firstName: string;
  lastName: string;
  documentFrontUrl: string;
  selfieUrl: string;
  adminNotes: string | null;
}

export interface AiStrategicOutput {
  ownerId: string;
  projectId: string;
  toolType: 'NICHE_FINDER' | 'PROJECT_READINESS' | 'SUGGEST_TERMS' | 'FINANCIAL_PROJECTIONS' | 'PITCH_GENERATION' | 'CHAT_ASSISTANT';
  aiOutput: any;
  acuCharged: number;
  createdAt: string;
  status: 'SUCCESS' | 'FAILED';
}

export interface AcuTransaction {
  userId: string;
  toolType: string;
  projectId: string;
  acuCharged: number;
  providerCost: number;
  platformMargin: number;
  transactionType: 'DEBIT' | 'CREDIT' | 'GRANT';
  createdAt: string;
}

// --- Types still used by pages (restored from the earlier version) ---
export type BlogPost = {
  id: string;
  title: string;
  slug: string;
  language: 'en' | 'fr' | 'es';
  meta_title: string;
  meta_description: string;
  keywords: string[];
  canonical_url: string;
  excerpt: string;
  content_markdown: string;
  hero_image_url: string;
  hero_image_hint: string;
  status: 'draft' | 'published';
  scheduled_for?: string;
  published_at?: string;
  seo_score?: number;
  primary_keyword: string;
  secondary_keywords: string[];
  createdAt: string;
  updatedAt: string;
};

export type Notification = {
  id: string;
  userId: string;
  title: string;
  description: string;
  date: string;
  read: boolean;
};

export type Investment = {
  id: string;
  userId: string;
  projectId: string;
  project: Pick<Project, 'title' | 'slug' | 'type' | 'imageUrl' | 'imageHint'>;
  amount: number;
  platform_fee?: number;
  total_paid?: number;
  status: 'Active' | 'Completed';
  date: string;
  roi: number;
  ownership?: number;
  repaid?: number;
};

export interface StripeAccountNode {
  accountId?: string | null;
  status: StripeConnectStatus;
  chargesEnabled?: boolean;
  payoutsEnabled?: boolean;
}

/** A bank account linked through Plaid. The access token never leaves the server. */
export interface BankLink {
  id: string;
  institutionName: string | null;
  accountName: string | null;
  accountMask: string | null;
  accountType: string | null;
  /** Whether the bank's account-holder name matches the user's name. */
  ownership: 'VERIFIED' | 'MISMATCH' | 'UNAVAILABLE';
  status: 'ACTIVE' | 'LOGIN_REQUIRED' | 'REVOKED';
  linkedAt: string;
}
