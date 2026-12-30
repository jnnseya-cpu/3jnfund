import {
  pgTable,
  pgEnum,
  uuid,
  text,
  varchar,
  integer,
  bigint,
  doublePrecision,
  numeric,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  customType,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/* -------------------------------------------------------------------------- */
/* Enums                                                                       */
/* -------------------------------------------------------------------------- */

export const userRole = pgEnum('user_role', [
  'INVESTOR',
  'PROJECT_OWNER',
  'ADMIN',
  'SUPER_ADMIN',
  'COMPLIANCE_OFFICER',
  'SUPPORT',
  'ACCOUNTING_OPERATOR',
]);

export const accountStatus = pgEnum('account_status', ['ACTIVE', 'SUSPENDED']);
export const profileStatus = pgEnum('profile_status', ['INCOMPLETE', 'COMPLETE']);
export const kycStatus = pgEnum('kyc_status', ['NOT_STARTED', 'SUBMITTED', 'APPROVED', 'REJECTED']);
export const stripeConnectStatus = pgEnum('stripe_connect_status', ['NOT_STARTED', 'PENDING', 'COMPLETED']);

export const projectStatus = pgEnum('project_status', [
  'DRAFT',
  'SUBMITTED',
  'PENDING_REVIEW',
  'LIVE',
  'FUNDED',
  'CLOSED',
  'REJECTED',
  'REVISION_REQUESTED',
]);
export const projectType = pgEnum('project_type', ['Equity', 'Royalty']);

export const investmentStatus = pgEnum('investment_status', ['CREATED', 'PAYMENT_PENDING', 'PAID', 'HELD', 'CANCELLED', 'REFUNDED']);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

/* -------------------------------------------------------------------------- */
/* Users & sessions                                                            */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 320 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    role: userRole('role').notNull().default('INVESTOR'),
    accountStatus: accountStatus('account_status').notNull().default('ACTIVE'),
    profileStatus: profileStatus('profile_status').notNull().default('INCOMPLETE'),
    kycStatus: kycStatus('kyc_status').notNull().default('NOT_STARTED'),
    stripeConnectStatus: stripeConnectStatus('stripe_connect_status').notNull().default('NOT_STARTED'),
    stripeAccountId: varchar('stripe_account_id', { length: 100 }),
    country: varchar('country', { length: 80 }),
    /** Currency the user prefers to see equivalents and pay in. Amounts themselves are always USD. */
    preferredCurrency: varchar('preferred_currency', { length: 3 }),
    /** Language for emails, SMS and in-app notices: en | fr. Follows the device at sign-up and the language picker after. */
    preferredLanguage: varchar('preferred_language', { length: 5 }).notNull().default('en'),
    /** Notification channel opt-outs: { [category]: { email?: false, sms?: false, push?: false, whatsapp?: true } }. */
    notificationPrefs: jsonb('notification_prefs').notNull().default({}),
    phone: varchar('phone', { length: 40 }),
    bio: text('bio'),
    avatarUrl: text('avatar_url'),
    coverImageUrl: text('cover_image_url'),
    riskTolerance: varchar('risk_tolerance', { length: 10 }),
    /** AI credit units bought with money. */
    acuPaidBalance: integer('acu_paid_balance').notNull().default(0),
    /** AI credit units granted for free (welcome bonus, promotions). */
    acuPromoBalance: integer('acu_promo_balance').notNull().default(0),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    /** When the person confirmed their email address with the link sent at sign-up. */
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    /** Two-step sign-in: the authenticator secret, encrypted (AES-256-GCM). */
    totpSecretEnc: text('totp_secret_enc'),
    /** A secret being set up, not yet confirmed with a code. */
    totpPendingEnc: text('totp_pending_enc'),
    totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
    /** The last 30-second step a code was accepted for, so a code cannot be used twice. */
    totpLastStep: integer('totp_last_step'),
    /** SHA-256 hashes of the unused recovery codes. */
    totpRecoveryHashes: jsonb('totp_recovery_hashes').$type<string[]>(),
    ...timestamps,
  },
  (t) => ({
    emailIdx: uniqueIndex('users_email_idx').on(t.email),
    roleIdx: index('users_role_idx').on(t.role),
  })
);

/**
 * Mobile-money payments through BitriPay or KODA. One row per provider intent;
 * the provider's own status (re-fetched, never taken from the browser) decides.
 */
export const providerPayments = pgTable(
  'provider_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: varchar('provider', { length: 20 }).notNull(),
    intentId: varchar('intent_id', { length: 120 }).notNull(),
    /** investment | topup | royalty, with the same refId convention as Stripe metadata. */
    kind: varchar('kind', { length: 20 }).notNull(),
    refId: varchar('ref_id', { length: 120 }).notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    checkoutUrl: text('checkout_url'),
    /** PENDING | SUCCEEDED | FAILED | REFUNDED | REFUND_MANUAL */
    status: varchar('status', { length: 20 }).notNull().default('PENDING'),
    providerStatus: varchar('provider_status', { length: 40 }),
    refundReference: varchar('refund_reference', { length: 120 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ intentIdx: uniqueIndex('provider_payments_intent_idx').on(t.provider, t.intentId), statusIdx: index('provider_payments_status_idx').on(t.status) })
);

/** Every communication attempt: one row per event x channel x recipient. */
export const commDeliveries = pgTable(
  'comm_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventKey: varchar('event_key', { length: 80 }).notNull(),
    channel: varchar('channel', { length: 20 }).notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Masked address, e.g. j***@gmail.com or +44 ••• 6101. */
    recipient: varchar('recipient', { length: 200 }),
    /** sent | delivered | sandbox | opted_out | skipped | failed */
    status: varchar('status', { length: 20 }).notNull(),
    provider: varchar('provider', { length: 30 }),
    subject: varchar('subject', { length: 300 }),
    error: varchar('error', { length: 500 }),
    isTest: boolean('is_test').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ createdIdx: index('comm_deliveries_created_idx').on(t.createdAt), userIdx: index('comm_deliveries_user_idx').on(t.userId) })
);

/**
 * Bank accounts linked through Plaid (only when Plaid is configured). The Plaid
 * access token is stored encrypted and never sent to the browser.
 */
export const bankLinks = pgTable(
  'bank_links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    itemId: varchar('item_id', { length: 100 }).notNull(),
    accessTokenEnc: text('access_token_enc').notNull(),
    institutionId: varchar('institution_id', { length: 50 }),
    institutionName: varchar('institution_name', { length: 200 }),
    accountId: varchar('account_id', { length: 100 }).notNull(),
    accountName: varchar('account_name', { length: 200 }),
    accountMask: varchar('account_mask', { length: 10 }),
    accountType: varchar('account_type', { length: 30 }),
    accountSubtype: varchar('account_subtype', { length: 30 }),
    /** VERIFIED | MISMATCH | UNAVAILABLE: whether the bank's holder names match the user. */
    ownership: varchar('ownership', { length: 20 }).notNull().default('UNAVAILABLE'),
    /** ACTIVE | LOGIN_REQUIRED | REVOKED */
    status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
    consentAt: timestamp('consent_at', { withTimezone: true }).notNull(),
    lastEvent: varchar('last_event', { length: 80 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ userIdx: index('bank_links_user_idx').on(t.userId), itemIdx: uniqueIndex('bank_links_item_idx').on(t.itemId) })
);

/** Password-reset links. Only a SHA-256 of the token is stored; each link expires and works once. */
export const passwordResets = pgTable(
  'password_resets',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ userIdx: index('password_resets_user_idx').on(t.userId) })
);

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the session token; the raw token only ever lives in the cookie. */
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),
    ip: varchar('ip', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ userIdx: index('sessions_user_idx').on(t.userId) })
);

/* -------------------------------------------------------------------------- */
/* Projects & investments                                                      */
/* -------------------------------------------------------------------------- */

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    status: projectStatus('status').notNull().default('DRAFT'),
    slug: varchar('slug', { length: 160 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    category: varchar('category', { length: 100 }).notNull().default(''),
    /** Where the business is based. */
    location: varchar('location', { length: 120 }).notNull().default(''),
    /** Where the founder lives (may differ from where the business is based). */
    founderCountry: varchar('founder_country', { length: 120 }).notNull().default(''),
    /** Where the business sells: up to 5 countries, or ["Worldwide"]. Empty means where it is based. */
    tradingMarkets: jsonb('trading_markets').$type<string[]>().notNull().default([]),
    investmentStage: varchar('investment_stage', { length: 80 }).notNull().default(''),
    type: projectType('type').notNull().default('Equity'),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),

    shortSummary: text('short_summary').notNull().default(''),
    fullDescription: text('full_description').notNull().default(''),
    founderName: varchar('founder_name', { length: 200 }).notNull().default(''),
    founderProfile: text('founder_profile').notNull().default(''),
    imageUrl: text('image_url'),
    imageHint: varchar('image_hint', { length: 120 }),
    videoUrl: text('video_url'),
    documents: jsonb('documents').$type<{ name: string; url: string }[]>().notNull().default([]),

    fundingRequestAmount: bigint('funding_request_amount', { mode: 'number' }).notNull().default(0),
    fundingTarget: bigint('funding_target', { mode: 'number' }).notNull().default(0),
    minimumFundingThreshold: bigint('minimum_funding_threshold', { mode: 'number' }).notNull().default(0),
    minimumInvestmentAmount: bigint('minimum_investment_amount', { mode: 'number' }).notNull().default(0),
    maximumInvestmentAmount: bigint('maximum_investment_amount', { mode: 'number' }).notNull().default(0),
    maximumInvestorCap: integer('maximum_investor_cap').notNull().default(0),
    platformSuccessFee: doublePrecision('platform_success_fee').notNull().default(0),
    campaignDurationDays: integer('campaign_duration_days').notNull().default(60),
    founderOwnershipRetained: doublePrecision('founder_ownership_retained').notNull().default(0),
    investorEquityPool: doublePrecision('investor_equity_pool').notNull().default(0),
    equityOffered: doublePrecision('equity_offered').notNull().default(0),
    profitShareOffered: doublePrecision('profit_share_offered').notNull().default(0),
    /** Royalty deals: investors are repaid until they receive this multiple of what they put in (e.g. 1.5). */
    royaltyRepaymentCap: doublePrecision('royalty_repayment_cap').notNull().default(1.5),
    /** Royalty deals: the longest period revenue is shared for, in months. */
    royaltyTermMonths: integer('royalty_term_months').notNull().default(60),
    royaltyPayoutFrequency: varchar('royalty_payout_frequency', { length: 20 }).notNull().default('QUARTERLY'),
    /** NET_COLLECTED_REVENUE | ADJUSTED_PROJECT_PROFIT: what the pool percentage is applied to. */
    royaltyPayoutBasis: varchar('royalty_payout_basis', { length: 32 }).notNull().default('NET_COLLECTED_REVENUE'),
    /** Days after a period ends for the founder to report and pay before it is overdue. */
    royaltyGraceDays: integer('royalty_grace_days').notNull().default(30),
    /** Months after the raise closes before the first royalty period starts (commencement). */
    royaltyCommencementMonths: integer('royalty_commencement_months').notNull().default(0),
    /** NOT_STARTED | ACTIVE | COMPLETED. Rights take effect when a royalty raise closes successfully. */
    royaltyStatus: varchar('royalty_status', { length: 20 }).notNull().default('NOT_STARTED'),
    royaltyStartAt: timestamp('royalty_start_at', { withTimezone: true }),
    royaltyEndAt: timestamp('royalty_end_at', { withTimezone: true }),
    useOfFunds: text('use_of_funds').notNull().default(''),

    revenueForecast: text('revenue_forecast').notNull().default(''),
    expenseForecast: text('expense_forecast').notNull().default(''),
    profitForecast: text('profit_forecast').notNull().default(''),
    cashFlowForecast: text('cash_flow_forecast').notNull().default(''),
    breakEvenAnalysis: text('break_even_analysis').notNull().default(''),
    investorReturnSimulation: text('investor_return_simulation').notNull().default(''),

    campaignHeadline: text('campaign_headline').notNull().default(''),
    campaignShortPitch: text('campaign_short_pitch').notNull().default(''),
    campaignFullPitch: text('campaign_full_pitch').notNull().default(''),
    investorFaq: text('investor_faq').notNull().default(''),
    campaignRiskNote: text('campaign_risk_note').notNull().default(''),
    /** Search and social-share text written by AI for the public raise page (refreshed when it goes live). */
    /** Numbers behind the raise page's charts and workflows (RaiseVisuals in @3jn/shared/visuals). */
    visuals: jsonb('visuals'),
    seo: jsonb('seo').$type<{ title: string; description: string; keywords: string[]; ogTitle: string; ogDescription: string; generatedAt: string }>(),

    founderDeclaration: boolean('founder_declaration').notNull().default(false),
    riskDisclosureAccepted: boolean('risk_disclosure_accepted').notNull().default(false),
    termsAccepted: boolean('terms_accepted').notNull().default(false),

    aiReadinessScore: integer('ai_readiness_score').notNull().default(0),
    /** The readiness breakdown (confidence, six components, founder fit, supporting figures), from the AI listing reviewer. */
    readiness: jsonb('readiness').$type<import('@3jn/shared/readiness').Readiness>(),
    raisedAmount: bigint('raised_amount', { mode: 'number' }).notNull().default(0),
    investorCount: integer('investor_count').notNull().default(0),
    reviewNotes: text('review_notes'),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    launchedAt: timestamp('launched_at', { withTimezone: true }),
    endDate: timestamp('end_date', { withTimezone: true }),
    /** Set when the raise ends: SUCCESS (paid out) or FAILED (investors refunded). */
    outcome: varchar('outcome', { length: 20 }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    /** The founder withdrew and deleted this raise after investors had paid: hidden, investors refunded, records kept. */
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
    /** Hidden from the public site by an admin (a funded raise); founder, investors and staff still see it. */
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
    hiddenReason: text('hidden_reason'),
    ...timestamps,
  },
  (t) => ({
    slugIdx: uniqueIndex('projects_slug_idx').on(t.slug),
    ownerIdx: index('projects_owner_idx').on(t.ownerId),
    statusIdx: index('projects_status_idx').on(t.status),
  })
);

export const investments = pgTable(
  'investments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    investorId: uuid('investor_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    processingFee: bigint('processing_fee', { mode: 'number' }).notNull().default(0),
    /** The card or mobile-money provider's fee the investor paid on top (cents). Not refundable. */
    providerFeeMinor: bigint('provider_fee_minor', { mode: 'number' }).notNull().default(0),
    equityPercentage: doublePrecision('equity_percentage').notNull().default(0),
    status: investmentStatus('status').notNull().default('CREATED'),
    paymentReference: varchar('payment_reference', { length: 120 }),
    /** The share channel that brought the investor (see @3jn/shared/promotion), if known. */
    source: varchar('source', { length: 24 }),
    ...timestamps,
  },
  (t) => ({
    investorIdx: index('investments_investor_idx').on(t.investorId),
    projectIdx: index('investments_project_idx').on(t.projectId),
  })
);

/** Visits to a public raise page per day and share channel, so founders can see what brings people in. */
export const raiseVisits = pgTable(
  'raise_visits',
  {
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    source: varchar('source', { length: 24 }).notNull(),
    day: varchar('day', { length: 10 }).notNull(),
    visits: integer('visits').notNull().default(0),
  },
  (t) => ({
    key: uniqueIndex('raise_visits_key').on(t.projectId, t.source, t.day),
  })
);

/* -------------------------------------------------------------------------- */
/* KYC                                                                         */
/* -------------------------------------------------------------------------- */

export const kycApplications = pgTable(
  'kyc_applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: kycStatus('status').notNull().default('SUBMITTED'),
    firstName: varchar('first_name', { length: 120 }).notNull(),
    lastName: varchar('last_name', { length: 120 }).notNull(),
    dateOfBirth: varchar('date_of_birth', { length: 10 }),
    country: varchar('country', { length: 80 }),
    address: text('address'),
    documentType: varchar('document_type', { length: 40 }),
    documentFrontFileId: uuid('document_front_file_id'),
    documentBackFileId: uuid('document_back_file_id'),
    selfieFileId: uuid('selfie_file_id'),
    proofOfAddressFileId: uuid('proof_of_address_file_id'),
    adminNotes: text('admin_notes'),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({
    userIdx: index('kyc_user_idx').on(t.userId),
    statusIdx: index('kyc_status_idx').on(t.status),
  })
);

/* -------------------------------------------------------------------------- */
/* Files (KYC documents, project images, pitch decks)                          */
/* -------------------------------------------------------------------------- */

export const files = pgTable(
  'files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: varchar('purpose', { length: 40 }).notNull(),
    filename: varchar('filename', { length: 255 }).notNull(),
    contentType: varchar('content_type', { length: 100 }).notNull(),
    size: integer('size').notNull(),
    /** Public files (project images) can be served to anyone; private ones only to owner and staff. */
    isPublic: boolean('is_public').notNull().default(false),
    data: bytea('data').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ ownerIdx: index('files_owner_idx').on(t.ownerId) })
);

/* -------------------------------------------------------------------------- */
/* AI credit (ACU) ledger & AI request log                                     */
/* -------------------------------------------------------------------------- */

export const walletLedger = pgTable(
  'wallet_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** WELCOME_BONUS | PROMO_GRANT | PAYMENT_CREDIT | ADMIN_CREDIT | AI_DEBIT | REVERSAL */
    type: varchar('type', { length: 30 }).notNull(),
    acuAmount: integer('acu_amount').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    note: text('note'),
    reference: varchar('reference', { length: 120 }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ userIdx: index('wallet_ledger_user_idx').on(t.userId, t.createdAt) })
);

export const aiRequests = pgTable(
  'ai_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    feature: varchar('feature', { length: 60 }).notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    provider: varchar('provider', { length: 20 }).notNull().default(''),
    model: varchar('model', { length: 80 }).notNull().default(''),
    latencyMs: integer('latency_ms').notNull().default(0),
    agentRunId: uuid('agent_run_id'),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    providerCost: doublePrecision('provider_cost').notNull().default(0),
    acuCharged: integer('acu_charged').notNull().default(0),
    output: jsonb('output'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ userIdx: index('ai_requests_user_idx').on(t.userId, t.createdAt) })
);

/* -------------------------------------------------------------------------- */
/* Notifications, audit log, newsletters                                       */
/* -------------------------------------------------------------------------- */

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description').notNull().default(''),
    link: text('link'),
    read: boolean('read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ userIdx: index('notifications_user_idx').on(t.userId, t.createdAt) })
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 80 }).notNull(),
    entityType: varchar('entity_type', { length: 40 }).notNull(),
    entityId: varchar('entity_id', { length: 80 }),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    ip: varchar('ip', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ createdIdx: index('audit_logs_created_idx').on(t.createdAt) })
);

export const newsletters = pgTable('newsletters', {
  id: uuid('id').primaryKey().defaultRandom(),
  audience: varchar('audience', { length: 30 }).notNull(),
  topic: varchar('topic', { length: 200 }).notNull(),
  subject: varchar('subject', { length: 250 }).notNull(),
  message: text('message').notNull(),
  ctaUrl: text('cta_url'),
  ctaLabel: varchar('cta_label', { length: 80 }),
  /** QUEUED until an email provider is configured; SENT afterwards. */
  status: varchar('status', { length: 20 }).notNull().default('QUEUED'),
  recipientCount: integer('recipient_count').notNull().default(0),
  sentBy: uuid('sent_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type UserRow = typeof users.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type InvestmentRow = typeof investments.$inferSelect;
export type KycRow = typeof kycApplications.$inferSelect;

/* -------------------------------------------------------------------------- */
/* Autosaved drafts (per user) and global settings                             */
/* -------------------------------------------------------------------------- */

export const drafts = pgTable(
  'drafts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** e.g. "projectDrafts/latest_deployment_node" */
    key: varchar('key', { length: 200 }).notNull(),
    data: jsonb('data').notNull(),
    ...timestamps,
  },
  (t) => ({ userKeyIdx: uniqueIndex('drafts_user_key_idx').on(t.userId, t.key) })
);

export const draftVersions = pgTable(
  'draft_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    draftId: uuid('draft_id').notNull().references(() => drafts.id, { onDelete: 'cascade' }),
    data: jsonb('data').notNull(),
    summary: text('summary'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ draftIdx: index('draft_versions_draft_idx').on(t.draftId, t.createdAt) })
);

export const settings = pgTable('settings', {
  key: varchar('key', { length: 100 }).primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/* -------------------------------------------------------------------------- */
/* AI agent runs                                                               */
/* -------------------------------------------------------------------------- */

export const agentRuns = pgTable(
  'agent_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    agent: varchar('agent', { length: 60 }).notNull(),
    /** event | schedule | manual | chat */
    trigger: varchar('trigger', { length: 20 }).notNull(),
    subjectType: varchar('subject_type', { length: 40 }),
    subjectId: varchar('subject_id', { length: 80 }),
    /** RUNNING | COMPLETED | AWAITING_APPROVAL | APPLIED | DISMISSED | FAILED */
    status: varchar('status', { length: 24 }).notNull().default('RUNNING'),
    provider: varchar('provider', { length: 20 }),
    model: varchar('model', { length: 80 }),
    /** The agent's structured conclusion (recommendation, summary, etc.). */
    output: jsonb('output'),
    /** Tool calls the agent made, for audit. */
    steps: jsonb('steps').$type<{ tool: string; input: unknown; ok: boolean; ms: number }[]>().notNull().default([]),
    /** What the agent proposes to change, applied automatically or after approval. */
    proposedAction: jsonb('proposed_action'),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    costUsd: doublePrecision('cost_usd').notNull().default(0),
    error: text('error'),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => ({
    agentIdx: index('agent_runs_agent_idx').on(t.agent, t.createdAt),
    statusIdx: index('agent_runs_status_idx').on(t.status),
    subjectIdx: index('agent_runs_subject_idx').on(t.subjectType, t.subjectId),
  })
);
export type AgentRunRow = typeof agentRuns.$inferSelect;

/* -------------------------------------------------------------------------- */
/* Risk assessments (AI) and founder payouts                                   */
/* -------------------------------------------------------------------------- */

export const riskAssessments = pgTable(
  'risk_assessments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    /** LOWER | MODERATE | HIGH | VERY_HIGH (relative to other deals on the platform). */
    level: varchar('level', { length: 12 }).notNull(),
    /** 0-100, higher is riskier. */
    score: integer('score').notNull(),
    dimensions: jsonb('dimensions').$type<{ key: string; label: string; score: number; note: string }[]>().notNull(),
    keyRisks: jsonb('key_risks').$type<{ title: string; severity: string; detail: string; mitigation: string }[]>().notNull(),
    strengths: jsonb('strengths').$type<string[]>().notNull().default([]),
    questionsForFounder: jsonb('questions_for_founder').$type<string[]>().notNull().default([]),
    /** Pages the AI analyst actually retrieved while researching this assessment. */
    sources: jsonb('sources').$type<{ title: string; url: string }[]>().notNull().default([]),
    /** The analyst's own costing of the business described, against the money raised. */
    fundingCheck: jsonb('funding_check').$type<{ neededUsd: number; raisingUsd: number; coveragePct: number; needs: { item: string; costUsd: number; basis: string }[]; verdict: string }>(),
    summary: text('summary').notNull(),
    provider: varchar('provider', { length: 20 }),
    model: varchar('model', { length: 80 }),
    agentRunId: uuid('agent_run_id'),
    /** Sample data from the development seed; never shown as a real assessment. */
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ projectIdx: index('risk_assessments_project_idx').on(t.projectId, t.createdAt) })
);
export type RiskAssessmentRow = typeof riskAssessments.$inferSelect;

/**
 * Live web research briefs kept for 24 hours, keyed by the exact task and input. Deep research can take
 * most of a server request's time; when the answer that follows is cut off, the next attempt reuses the
 * brief instead of researching again, so it finishes.
 */
/**
 * Ask AI use by people who are not signed in, in US dollars of AI cost. Keyed by a browser cookie
 * ("c:...") and by a hashed network address per day ("ip:...:YYYY-MM-DD") so the free allowance
 * cannot be renewed just by clearing cookies.
 */
export const anonAiUsage = pgTable('anon_ai_usage', {
  visitorKey: varchar('visitor_key', { length: 100 }).primaryKey(),
  costUsd: doublePrecision('cost_usd').notNull().default(0),
  messages: integer('messages').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Journal articles: written with the AI blog writer, edited and published by staff. */
export const blogPosts = pgTable(
  'blog_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 200 }).notNull(),
    language: varchar('language', { length: 5 }).notNull().default('en'),
    title: varchar('title', { length: 300 }).notNull(),
    metaTitle: varchar('meta_title', { length: 120 }).notNull(),
    metaDescription: varchar('meta_description', { length: 200 }).notNull(),
    keywords: jsonb('keywords').$type<string[]>().notNull().default([]),
    excerpt: text('excerpt').notNull().default(''),
    contentMarkdown: text('content_markdown').notNull(),
    heroImageUrl: text('hero_image_url'),
    status: varchar('status', { length: 12 }).notNull().default('draft'),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({ slugIdx: uniqueIndex('blog_posts_slug_idx').on(t.slug), statusIdx: index('blog_posts_status_idx').on(t.status, t.publishedAt) })
);
export type BlogPostRow = typeof blogPosts.$inferSelect;

/**
 * Connections that carry a funded raise over to a partner platform (Niche Finder). Only the token's hash
 * is stored; the partner's server reads the raise with its API key until the founder disconnects.
 */
export const partnerHandoffs = pgTable(
  'partner_handoffs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    partner: varchar('partner', { length: 40 }).notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    firstReadAt: timestamp('first_read_at', { withTimezone: true }),
    readCount: integer('read_count').notNull().default(0),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    /** Set when the founder disconnects (or connects again, which replaces the old link). */
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ tokenIdx: uniqueIndex('partner_handoffs_token_idx').on(t.tokenHash) })
);

export const aiResearchBriefs = pgTable('ai_research_briefs', {
  cacheKey: varchar('cache_key', { length: 64 }).primaryKey(),
  task: varchar('task', { length: 80 }).notNull(),
  brief: text('brief').notNull(),
  sources: jsonb('sources').$type<{ url: string; title?: string }[]>().notNull().default([]),
  provider: varchar('provider', { length: 20 }),
  model: varchar('model', { length: 80 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const payouts = pgTable(
  'payouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    currency: varchar('currency', { length: 3 }).notNull(),
    /** Total raised from investors (excluding their 2% processing fees). */
    grossAmount: bigint('gross_amount', { mode: 'number' }).notNull(),
    successFee: bigint('success_fee', { mode: 'number' }).notNull(),
    netAmount: bigint('net_amount', { mode: 'number' }).notNull(),
    /** PENDING | WAITING_FOR_SIGNATURE | WAITING_FOR_DOCUMENTS | WAITING_FOR_ACCOUNT | PAID | FAILED */
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    transferReference: varchar('transfer_reference', { length: 120 }),
    error: text('error'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({ projectIdx: uniqueIndex('payouts_project_idx').on(t.projectId) })
);

/* -------------------------------------------------------------------------- */
/* Document requests and agreements                                           */
/* -------------------------------------------------------------------------- */

/**
 * A document the platform asks a user for (e.g. a founder's certificate of incorporation).
 * REQUESTED -> SUBMITTED -> ACCEPTED, or SUBMITTED -> REJECTED -> (resubmitted) SUBMITTED.
 * Required requests on a raise must be ACCEPTED before the founder is paid.
 */
export const documentRequests = pgTable(
  'document_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 40 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    message: text('message').notNull().default(''),
    required: boolean('required').notNull().default(true),
    status: varchar('status', { length: 20 }).notNull().default('REQUESTED'),
    fileIds: jsonb('file_ids').$type<string[]>().notNull().default([]),
    responseNote: text('response_note'),
    reviewNote: text('review_note'),
    dueAt: timestamp('due_at', { withTimezone: true }),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({
    userIdx: index('doc_requests_user_idx').on(t.userId),
    projectIdx: index('doc_requests_project_idx').on(t.projectId),
    statusIdx: index('doc_requests_status_idx').on(t.status),
    /** One standard request of each kind per raise. */
    projectKindIdx: uniqueIndex('doc_requests_project_kind_idx').on(t.projectId, t.kind).where(sql`${t.projectId} is not null and ${t.kind} <> 'OTHER'`),
  })
);

/**
 * A legal agreement generated from an approved template when a raise succeeds:
 * the founder's issuer agreement and one investor agreement per paid investment.
 * The text never changes after it is created; contentHash proves it. Signing records
 * the typed name, time, IP and browser, and seals them with signatureHash.
 */
export const agreements = pgTable(
  'agreements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Natural key so generation is idempotent: issuer:<projectId> or investor:<investmentId>. */
    key: varchar('key', { length: 80 }).notNull(),
    kind: varchar('kind', { length: 40 }).notNull(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
    investmentId: uuid('investment_id').references(() => investments.id, { onDelete: 'restrict' }),
    partyId: uuid('party_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 200 }).notNull(),
    templateVersion: varchar('template_version', { length: 20 }).notNull(),
    bodyHtml: text('body_html').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    /** PENDING_SIGNATURE | SIGNED | VOID */
    status: varchar('status', { length: 20 }).notNull().default('PENDING_SIGNATURE'),
    signerName: varchar('signer_name', { length: 200 }),
    signedAt: timestamp('signed_at', { withTimezone: true }),
    signerIp: varchar('signer_ip', { length: 64 }),
    signerUserAgent: varchar('signer_user_agent', { length: 300 }),
    signatureHash: varchar('signature_hash', { length: 64 }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({
    keyIdx: uniqueIndex('agreements_key_idx').on(t.key),
    projectIdx: index('agreements_project_idx').on(t.projectId),
    partyIdx: index('agreements_party_idx').on(t.partyId),
  })
);

/* -------------------------------------------------------------------------- */
/* Royalty / revenue share servicing                                           */
/* -------------------------------------------------------------------------- */

/**
 * One reporting period of a royalty contract.
 * OPEN -> EVIDENCE_RECEIVED -> RECONCILED -> PAYABLE -> PAYING -> SETTLED, with
 * OVERDUE and DISPUTED as exceptions. All money is in minor units (cents).
 */
export const royaltyPeriods = pgTable(
  'royalty_periods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
    index: integer('index').notNull(),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    isFinal: boolean('is_final').notNull().default(false),
    status: varchar('status', { length: 24 }).notNull().default('OPEN'),
    currency: varchar('currency', { length: 3 }).notNull(),
    basis: varchar('basis', { length: 32 }).notNull(),
    rateBps: integer('rate_bps').notNull(),
    grossReceiptsMinor: bigint('gross_receipts_minor', { mode: 'bigint' }),
    deductionsMinor: bigint('deductions_minor', { mode: 'bigint' }),
    basisMinor: bigint('basis_minor', { mode: 'bigint' }),
    evidence: jsonb('evidence').$type<{ fileId: string; name: string }[]>().notNull().default([]),
    note: text('note'),
    submittedBy: uuid('submitted_by').references(() => users.id, { onDelete: 'set null' }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    /** The reviewer's findings (AI auditor or staff). */
    reconciliation: jsonb('reconciliation').$type<Record<string, unknown>>(),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    approvedByAgentRun: uuid('approved_by_agent_run'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    poolMinor: bigint('pool_minor', { mode: 'bigint' }),
    fundingMinor: bigint('funding_minor', { mode: 'bigint' }),
    residualMinor: bigint('residual_minor', { mode: 'bigint' }),
    paymentReference: varchar('payment_reference', { length: 120 }),
    fundedAt: timestamp('funded_at', { withTimezone: true }),
    settledAt: timestamp('settled_at', { withTimezone: true }),
    disputeReason: text('dispute_reason'),
    overdueNotifiedAt: timestamp('overdue_notified_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({ projectIndex: uniqueIndex('royalty_periods_project_index').on(t.projectId, t.index) })
);

/**
 * What one holder is owed for one period. Unique per (period, investor), which
 * also makes remittance idempotent: a holder is never paid twice for a period.
 * PENDING | CARRIED_FORWARD | WAITING_FOR_ACCOUNT | PAID | FAILED
 */
export const royaltyEntitlements = pgTable(
  'royalty_entitlements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    periodId: uuid('period_id').notNull().references(() => royaltyPeriods.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'restrict' }),
    investorId: uuid('investor_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    currency: varchar('currency', { length: 3 }).notNull(),
    creditedMinor: bigint('credited_minor', { mode: 'bigint' }).notNull(),
    targetMinor: bigint('target_minor', { mode: 'bigint' }).notNull(),
    grossMinor: bigint('gross_minor', { mode: 'bigint' }).notNull(),
    allocatedMinor: bigint('allocated_minor', { mode: 'bigint' }).notNull(),
    carriedInMinor: bigint('carried_in_minor', { mode: 'bigint' }).notNull().default(sql`0`),
    payableMinor: bigint('payable_minor', { mode: 'bigint' }).notNull(),
    capReached: boolean('cap_reached').notNull().default(false),
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    transferReference: varchar('transfer_reference', { length: 120 }),
    attempts: integer('attempts').notNull().default(0),
    error: text('error'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({
    periodInvestor: uniqueIndex('royalty_entitlements_period_investor').on(t.periodId, t.investorId),
    investorIdx: index('royalty_entitlements_investor_idx').on(t.investorId),
  })
);

/* -------------------------------------------------------------------------- */
/* AI Launch Copilot                                                           */
/* -------------------------------------------------------------------------- */

/**
 * One founder's journey from idea to submitted raise, run by AI.
 * stage: niches -> plan -> terms -> projections -> pitch -> assemble -> done
 * status: RUNNING | CHOOSE_NICHE | NEEDS_CREDITS | READY | FAILED | SUBMITTED
 */
/**
 * "Fix it with AI" runs: the AI revises a raise sent back for changes, in the background (it can take minutes).
 * A run cut off by the server time limit is started again by the founder's next check, at most 3 times.
 */
export const raiseRevisions = pgTable(
  'raise_revisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** RUNNING | DONE | FAILED */
    status: varchar('status', { length: 12 }).notNull().default('RUNNING'),
    result: jsonb('result').$type<{ changes: string[]; founderToDo: string[]; creditsCharged: number }>(),
    error: text('error'),
    /** The parts of the revision already written (by part name), so a run cut off by the server carries on from them. */
    progress: jsonb('progress').$type<Record<string, unknown>>().notNull().default({}),
    attempts: integer('attempts').notNull().default(1),
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({ projectIdx: index('raise_revisions_project_idx').on(t.projectId) })
);

/**
 * A raise's texts translated into one language by the AI (title, story, forecasts, FAQ, chart labels, the risk
 * assessment), so investors can read it in their own language. Kept until the source texts change (sourceHash).
 * lang "src" holds the detected language the founder wrote in.
 */
export const projectTranslations = pgTable(
  'project_translations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    lang: varchar('lang', { length: 8 }).notNull(),
    sourceHash: varchar('source_hash', { length: 64 }).notNull(),
    /** RUNNING | READY | SAME (already in this language) | FAILED */
    status: varchar('status', { length: 12 }).notNull().default('RUNNING'),
    /** Translated text by path (e.g. "p.fullDescription", "r.keyRisks.0.detail"). */
    items: jsonb('items').$type<Record<string, string>>().notNull().default({}),
    /** A short digest of the original text each path was translated from: a text is done when its digest matches. */
    sourceDigests: jsonb('source_digests').$type<Record<string, string>>().notNull().default({}),
    /** The language the founder wrote in (as detected). */
    sourceLang: varchar('source_lang', { length: 8 }),
    error: text('error'),
    ...timestamps,
  },
  (t) => ({ projectLangIdx: uniqueIndex('project_translations_project_lang_idx').on(t.projectId, t.lang) })
);

export const copilotSessions = pgTable(
  'copilot_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 24 }).notNull().default('RUNNING'),
    stage: varchar('stage', { length: 24 }).notNull(),
    intake: jsonb('intake').$type<Record<string, unknown>>().notNull(),
    niches: jsonb('niches').$type<Record<string, unknown>[]>(),
    chosenNiche: jsonb('chosen_niche').$type<Record<string, unknown>>(),
    plan: jsonb('plan').$type<Record<string, unknown>>(),
    terms: jsonb('terms').$type<Record<string, unknown>>(),
    projections: jsonb('projections').$type<Record<string, unknown>>(),
    pitch: jsonb('pitch').$type<Record<string, unknown>>(),
    /** The AI risk assessment of the draft, shown to the founder before they submit. */
    risk: jsonb('risk').$type<Record<string, unknown>>(),
    /** Every AI step with its cost, provider and timing, shown to the founder. */
    steps: jsonb('steps').$type<{ stage: string; status: string; credits: number; provider: string | null; at: string; error?: string }[]>().notNull().default([]),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    creditsSpent: integer('credits_spent').notNull().default(0),
    creditsNeeded: integer('credits_needed').notNull().default(0),
    error: text('error'),
    /** While a server request is working on the session; after it, the next check carries on. */
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    /** How many times the current step was started without finishing (the server cut it off). */
    stageTries: integer('stage_tries').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ ownerIdx: index('copilot_sessions_owner_idx').on(t.ownerId) })
);

/**
 * Exchange rates used only to show local equivalents of USD amounts.
 * `perUsd` is units of the currency per 1 USD. Refreshed from FX_RATES_URL.
 */
export const fxRates = pgTable('fx_rates', {
  currency: varchar('currency', { length: 3 }).primaryKey(),
  perUsd: numeric('per_usd', { precision: 24, scale: 10 }).notNull(),
  source: varchar('source', { length: 200 }).notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Rate-limit counters shared by every server instance. `key` is a SHA-256 hash, never a raw email or IP. */
export const rateLimits = pgTable('rate_limits', {
  key: varchar('key', { length: 64 }).primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
});

/** Errors seen on the server or in visitors' browsers, grouped by fingerprint, for triage and automatic bug reports. */
export const errorEvents = pgTable(
  'error_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** SHA-256 of source + route + normalised message: one row per distinct problem. */
    fingerprint: varchar('fingerprint', { length: 64 }).notNull(),
    /** 'server' or 'client'. */
    source: varchar('source', { length: 10 }).notNull(),
    route: varchar('route', { length: 300 }).notNull(),
    method: varchar('method', { length: 10 }),
    name: varchar('name', { length: 120 }),
    /** Message and stack with emails, tokens, numbers and query strings removed. */
    message: text('message').notNull(),
    stack: text('stack'),
    count: integer('count').notNull().default(1),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    /** open → reported (issue filed) → resolved / ignored. A resolved error that happens again reopens. */
    status: varchar('status', { length: 12 }).notNull().default('open'),
    issueUrl: text('issue_url'),
    reportedAt: timestamp('reported_at', { withTimezone: true }),
    /** The AI triage: severity, likely cause and where to look. */
    triage: jsonb('triage').$type<{ title?: string; severity?: string; likelyCause?: string; whereToLook?: string[]; userImpact?: string }>(),
  },
  (t) => ({
    fingerprintIdx: uniqueIndex('error_events_fingerprint_idx').on(t.fingerprint),
    statusIdx: index('error_events_status_idx').on(t.status, t.lastSeenAt),
  })
);
