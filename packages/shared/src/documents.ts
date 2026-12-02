/**
 * Documents the platform asks users for, and the agreements they sign.
 * Shared by the server (which enforces the workflow) and the screens (which explain it).
 */

export const DOC_KINDS = [
  { value: 'INCORPORATION', label: 'Certificate of incorporation', hint: 'The company registration certificate (RCCM or equivalent) showing the company name and number.' },
  { value: 'STATUTES', label: 'Articles of association (statutes)', hint: 'The current articles, so the share issue can be checked against them.' },
  { value: 'DIRECTORS_UBO', label: 'Directors and beneficial owners', hint: 'A list of directors and of every person who owns or controls 25% or more, with an ID for each.' },
  { value: 'FINANCIAL_STATEMENTS', label: 'Latest financial statements', hint: 'Last year’s accounts, or management accounts if the company is younger than a year.' },
  { value: 'BANK_STATEMENT', label: 'Company bank statement', hint: 'A statement from the last three months in the company’s name, for the payout account.' },
  { value: 'PROOF_OF_ADDRESS', label: 'Proof of business address', hint: 'A utility bill, lease or official letter from the last three months.' },
  { value: 'TAX_CERTIFICATE', label: 'Tax registration', hint: 'The company’s tax number certificate (NIF or equivalent).' },
  { value: 'LICENCE', label: 'Operating licence or permit', hint: 'Any licence the business needs to operate legally.' },
  { value: 'BUSINESS_PLAN', label: 'Business plan', hint: 'The plan behind the raise, if it is not already on the project page.' },
  { value: 'SOURCE_OF_FUNDS', label: 'Source of funds', hint: 'For large investments: where the money comes from (payslips, sale contract, bank statements).' },
  { value: 'OTHER', label: 'Other document', hint: '' },
] as const;
export type DocKind = (typeof DOC_KINDS)[number]['value'];
export const docKind = (k: string) => DOC_KINDS.find((d) => d.value === k) ?? DOC_KINDS[DOC_KINDS.length - 1];
export const isDocKind = (k: unknown): k is DocKind => DOC_KINDS.some((d) => d.value === k);

/** Asked of every founder when a raise is submitted. Required ones must be accepted before payout. */
export const STANDARD_FOUNDER_DOCS: { kind: DocKind; required: boolean }[] = [
  { kind: 'INCORPORATION', required: true },
  { kind: 'STATUTES', required: true },
  { kind: 'DIRECTORS_UBO', required: true },
  { kind: 'FINANCIAL_STATEMENTS', required: true },
  { kind: 'BANK_STATEMENT', required: true },
  { kind: 'TAX_CERTIFICATE', required: false },
];

export const REQUEST_STATUSES = {
  REQUESTED: { label: 'To upload', tone: 'warning' },
  SUBMITTED: { label: 'Being checked', tone: 'info' },
  ACCEPTED: { label: 'Accepted', tone: 'success' },
  REJECTED: { label: 'Needs a new upload', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'muted' },
} as const;
export type RequestStatus = keyof typeof REQUEST_STATUSES;

export const AGREEMENT_KINDS = {
  ISSUER_EQUITY: 'Issuer agreement: share issue',
  ISSUER_REVENUE_SHARE: 'Issuer agreement: revenue share',
  INVESTOR_SUBSCRIPTION: 'Subscription agreement',
  INVESTOR_REVENUE_SHARE: 'Revenue-share agreement',
} as const;
export type AgreementKind = keyof typeof AGREEMENT_KINDS;

export const AGREEMENT_STATUSES = {
  PENDING_SIGNATURE: { label: 'Waiting for your signature', tone: 'warning' },
  SIGNED: { label: 'Signed', tone: 'success' },
  VOID: { label: 'Cancelled', tone: 'muted' },
} as const;

/** Days a user has to upload a requested document, and to sign an agreement, before reminders. */
export const REQUEST_DUE_DAYS = 14;
export const SIGN_DUE_DAYS = 14;
