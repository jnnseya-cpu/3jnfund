/**
 * Communication events. Every message the platform sends is one of these
 * events; the engine (packages/backend/src/comms.ts) fans it out to the
 * channels listed here. Mandatory events ignore the user's channel opt-outs
 * (security, money and compliance notices).
 *
 * Only events the platform actually sends are listed, so nothing here is dead.
 */
export const CHANNELS = ['inapp', 'email', 'sms', 'whatsapp', 'push'] as const;
export type Channel = (typeof CHANNELS)[number];
/** Channels a user can switch off (in-app is always on). */
export const OPTIONAL_CHANNELS: Channel[] = ['email', 'sms', 'whatsapp', 'push'];
/** Channels that stay off until the user turns them on (and that mandatory notices never force). */
export const OPT_IN_CHANNELS: Channel[] = ['whatsapp'];

export const CHANNEL_LABELS: Record<Channel, string> = { inapp: 'In-app', email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp', push: 'Push' };

export type Severity = 'info' | 'success' | 'warning' | 'critical';

export type CommsEvent = {
  key: string;
  category: string;
  name: string;
  /** Example subject and message, for previews and test sends. */
  sample: { title: string; body: string; link: string };
  severity: Severity;
  channels: Channel[];
  mandatory?: boolean;
  /** Who receives it. */
  audience: 'investor' | 'founder' | 'user' | 'staff';
};

const e = (
  key: string,
  category: string,
  name: string,
  severity: Severity,
  channels: Channel[],
  audience: CommsEvent['audience'],
  sample: CommsEvent['sample'],
  mandatory = false
): CommsEvent => ({ key, category, name, severity, channels, audience, sample, ...(mandatory ? { mandatory } : {}) });

export const CATEGORIES = [
  'Account',
  'Sign-in & security',
  'Identity verification',
  'Investing',
  'Raising',
  'Funding outcome & payouts',
  'Documents & agreements',
  'Revenue share',
  'Wallet & AI credits',
  'AI copilot & agents',
  'Bank linking',
] as const;

export const EVENTS: CommsEvent[] = [
  // Account
  e('account.welcome', 'Account', 'Welcome', 'info', ['inapp', 'email'], 'user', { title: 'Welcome to 3JN Fund', body: 'Complete identity verification to start investing or raising.', link: '/kyc' }),

  // Sign-in & security
  e('security.new_sign_in', 'Sign-in & security', 'New device signed in', 'warning', ['inapp', 'email'], 'user', { title: 'New sign-in to your account', body: 'Your account was signed in from a new device or browser (Chrome on Windows). If this was not you, reset your password now.', link: '/dashboard/account' }, true),
  e('security.two_step_changed', 'Sign-in & security', 'Two-step sign-in turned on or off', 'warning', ['inapp', 'email'], 'user', { title: 'Two-step sign-in was turned on', body: 'Your account now asks for a code from your authenticator app when you sign in. If this was not you, reset your password now.', link: '/dashboard/account?tab=security' }, true),
  e('security.password_changed', 'Sign-in & security', 'Password changed', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'user', { title: 'Your password was changed', body: 'Your password was changed and other devices were signed out. If this was not you, reset your password now.', link: '/forgot-password' }, true),
  e('security.password_reset', 'Sign-in & security', 'Password reset', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'user', { title: 'Your password was reset', body: 'Your password was reset with an emailed link and every device was signed out. If this was not you, contact support@3jncrowdfunding.com.', link: '/dashboard/account' }, true),

  // Identity verification
  e('kyc.submitted', 'Identity verification', 'Verification submitted', 'info', ['inapp', 'email'], 'user', { title: 'Verification submitted', body: 'We are reviewing your documents. This usually takes one to two working days.', link: '/kyc' }),
  e('kyc.approved', 'Identity verification', 'Identity verified', 'success', ['inapp', 'email', 'push'], 'user', { title: 'Identity verified', body: 'You can now invest and raise on 3JN Fund.', link: '/kyc' }),
  e('kyc.rejected', 'Identity verification', 'Verification needs attention', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'user', { title: 'Verification needs attention', body: 'The photo of your ID was unreadable. Please upload a clearer one.', link: '/kyc' }, true),

  // Investing
  e('investment.confirmed', 'Investing', 'Investment confirmed', 'success', ['inapp', 'email', 'push'], 'investor', { title: 'Investment confirmed', body: 'Your investment in Kivu Highlands Coffee is confirmed.', link: '/dashboard/portfolio' }),
  e('investment.refunded', 'Investing', 'Investment refunded', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'investor', { title: 'Investment refunded', body: 'Kivu Highlands Coffee did not reach its minimum, so your $1,020 payment (including fees) has been refunded in full.', link: '/dashboard/portfolio' }, true),

  // Raising
  e('raise.investment_received', 'Raising', 'New investment received', 'success', ['inapp', 'email', 'push'], 'founder', { title: 'New investment received', body: 'Kivu Highlands Coffee received a new investment.', link: '/dashboard' }),
  e('raise.live', 'Raising', 'Raise approved and live', 'success', ['inapp', 'email', 'push'], 'founder', { title: 'Your project is live', body: 'Kivu Highlands Coffee is now open to investors.', link: '/projects' }),
  e('raise.changes_requested', 'Raising', 'Changes requested', 'warning', ['inapp', 'email'], 'founder', { title: 'Changes requested on your project', body: 'Please add three years of revenue figures to your financials.', link: '/projects' }),
  e('raise.rejected', 'Raising', 'Raise not approved', 'warning', ['inapp', 'email'], 'founder', { title: 'Your project was not approved', body: 'The business does not meet our listing rules yet.', link: '/projects' }, true),

  // Funding outcome & payouts
  e('raise.removed', 'Raising', 'Raise removed by 3JN Fund', 'warning', ['inapp', 'email'], 'founder', { title: 'Your raise was removed', body: '3JN Fund removed Kivu Highlands Coffee from the platform. Any investors who paid are being refunded in full.', link: '/dashboard' }, true),
  e('raise.hidden', 'Raising', 'Raise hidden or shown again by 3JN Fund', 'info', ['inapp', 'email'], 'founder', { title: 'Your raise is hidden from the site', body: '3JN Fund hid Kivu Highlands Coffee from the public site. Your agreements, payouts and investor updates carry on.', link: '/dashboard' }, true),
  e('raise.restored', 'Raising', 'Withdrawn raise restored by 3JN Fund', 'info', ['inapp', 'email'], 'founder', { title: 'Your raise is back', body: '3JN Fund restored Kivu Highlands Coffee. It is back in your dashboard as a draft.', link: '/dashboard' }, true),
  e('raise.succeeded', 'Funding outcome & payouts', 'Raise succeeded', 'success', ['inapp', 'email', 'sms', 'whatsapp', 'push'], 'founder', { title: 'Your raise succeeded', body: 'Kivu Highlands Coffee raised $252,000 USD. We are sending you $240,000 USD after the $12,000 success fee.', link: '/dashboard' }),
  e('raise.next_steps', 'Funding outcome & payouts', 'Next steps after a successful raise (Niche Finder)', 'info', ['inapp', 'email'], 'founder', { title: 'Turn your raise into results', body: 'Congratulations: Kivu Highlands Coffee reached its goal. You can now use Niche Finder (nichefinderhq.com) for what comes next: go-to-market, setting up and running your business. Open a Niche Finder account, then connect this raise.', link: '/dashboard' }, true),
  e('raise.failed', 'Funding outcome & payouts', 'Raise closed without reaching its minimum', 'warning', ['inapp', 'email'], 'founder', { title: 'Your raise has closed', body: 'Kivu Highlands Coffee did not reach its minimum, so all investors are being refunded. You can relaunch with new terms.', link: '/dashboard' }, true),
  e('payout.connect_account', 'Funding outcome & payouts', 'Connect a payout account', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'founder', { title: 'Connect your payout account', body: 'Kivu Highlands Coffee was funded. Connect your bank account to receive your funds.', link: '/dashboard/account?tab=payouts' }, true),
  e('payout.sent', 'Funding outcome & payouts', 'Funds sent', 'success', ['inapp', 'email', 'sms', 'whatsapp'], 'founder', { title: 'Funds sent', body: 'Your payout for Kivu Highlands Coffee is on its way to your bank account.', link: '/dashboard' }, true),

  e('payments.manual_refund_needed', 'Funding outcome & payouts', 'Investor needs a manual refund', 'critical', ['inapp', 'email'], 'staff', { title: 'Refund an investor by mobile money', body: 'Kivu Highlands Coffee did not reach its minimum. Refund $1,020 to the investor\'s mobile-money account (KODA payment int_123), then mark it refunded.', link: '/dashboard/admin/payouts' }, true),

  // Documents & agreements
  e('documents.requested', 'Documents & agreements', 'Document requested', 'warning', ['inapp', 'email'], 'user', { title: 'Document needed: Certificate of incorporation', body: 'Please upload the company registration certificate in Documents.', link: '/dashboard/documents' }, true),
  e('documents.overdue', 'Documents & agreements', 'Document overdue', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'user', { title: 'Reminder: Certificate of incorporation', body: 'This document is overdue. Please upload it in Documents.', link: '/dashboard/documents' }, true),
  e('documents.accepted', 'Documents & agreements', 'Document accepted', 'success', ['inapp', 'email'], 'user', { title: 'Document accepted: Certificate of incorporation', body: 'Thank you. Nothing more is needed for this document.', link: '/dashboard/documents' }),
  e('documents.rejected', 'Documents & agreements', 'Document needs a new upload', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'user', { title: 'Please upload again: Company bank statement', body: 'The statement must be in the company’s name and less than three months old.', link: '/dashboard/documents' }, true),
  e('documents.submitted', 'Documents & agreements', 'Document waiting for review', 'info', ['inapp', 'email'], 'staff', { title: 'Document to check: Certificate of incorporation', body: 'A user uploaded a requested document.', link: '/dashboard/admin/documents' }),
  e('agreement.ready_to_sign', 'Documents & agreements', 'Agreement ready to sign', 'warning', ['inapp', 'email', 'sms', 'whatsapp', 'push'], 'user', { title: 'Please sign: Subscription agreement', body: 'Kivu Highlands Coffee reached its goal. Sign your agreement within 14 days so your rights are recorded.', link: '/dashboard/documents' }, true),
  e('agreement.reminder', 'Documents & agreements', 'Signature reminder', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'user', { title: 'Reminder: please sign Subscription agreement: Kivu Highlands Coffee', body: 'Your signature is still needed.', link: '/dashboard/documents' }, true),
  e('payout.waiting_for_documents', 'Funding outcome & payouts', 'Payout waiting for documents', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'founder', { title: 'Documents needed before your payout', body: 'Kivu Highlands Coffee was funded. We still need: Company bank statement.', link: '/dashboard/documents' }, true),

  // Revenue share
  e('royalty.payment_due', 'Revenue share', 'Royalty payment due', 'warning', ['inapp', 'email', 'sms', 'whatsapp'], 'founder', { title: 'Royalty payment due', body: 'Period 3 of Harvest Valley Vineyards is approved. Please pay $2,000.00 USD to your investors by 2027-01-15.', link: '/dashboard/royalties' }, true),
  e('royalty.period_settled', 'Revenue share', 'Period settled with nothing to pay', 'info', ['inapp', 'email'], 'founder', { title: 'Royalty period settled', body: 'Period 3 of Harvest Valley Vineyards is approved with nothing to pay this time.', link: '/dashboard/royalties' }),
  e('royalty.report_attention', 'Revenue share', 'Report needs attention', 'warning', ['inapp', 'email'], 'founder', { title: 'Royalty report needs attention', body: 'Period 3 of Harvest Valley Vineyards: the bank statement does not cover the whole period. Please update your report and evidence.', link: '/dashboard/royalties' }),
  e('royalty.report_overdue', 'Revenue share', 'Report overdue', 'critical', ['inapp', 'email', 'sms', 'whatsapp'], 'founder', { title: 'Royalty report overdue', body: 'Period 3 of Harvest Valley Vineyards has not been reported. Please report it with evidence now.', link: '/dashboard/royalties' }, true),
  e('royalty.payment_overdue', 'Revenue share', 'Payment overdue', 'critical', ['inapp', 'email', 'sms', 'whatsapp'], 'founder', { title: 'Royalty payment overdue', body: 'Your payment of $2,000.00 USD for period 3 of Harvest Valley Vineyards is overdue.', link: '/dashboard/royalties' }, true),
  e('royalty.payment_received', 'Revenue share', 'Revenue-share payment received', 'success', ['inapp', 'email', 'push'], 'investor', { title: 'Revenue-share payment received', body: 'You received $20.00 USD from Harvest Valley Vineyards for period 3.', link: '/dashboard' }),
  e('royalty.connect_bank', 'Revenue share', 'Connect a bank to receive payments', 'warning', ['inapp', 'email'], 'investor', { title: 'Connect a bank account to receive payments', body: 'You have $20.00 USD from Harvest Valley Vineyards waiting. Connect your bank account to receive it.', link: '/dashboard/account?tab=payouts' }),
  e('royalty.contract_complete', 'Revenue share', 'Revenue-share contract complete', 'info', ['inapp', 'email'], 'investor', { title: 'Revenue-share contract complete', body: 'Harvest Valley Vineyards has repaid every investor up to the agreed cap. Your payment history stays in your portfolio.', link: '/dashboard' }),
  e('royalty.staff_review', 'Revenue share', 'Report waiting for review', 'warning', ['inapp', 'email'], 'staff', { title: 'Royalty report needs a review', body: 'Period 3 of Harvest Valley Vineyards was escalated by the AI auditor.', link: '/dashboard/admin/royalties' }),

  // Wallet & AI credits
  e('wallet.credits_added', 'Wallet & AI credits', 'AI credits added', 'success', ['inapp', 'email'], 'user', { title: 'AI credits added', body: '1,000 credits were added to your wallet.', link: '/dashboard/wallet' }),
  e('wallet.topup_needed', 'Wallet & AI credits', 'Top up to continue', 'warning', ['inapp', 'email', 'push'], 'founder', { title: 'Top up to continue your raise', body: 'The next step (Financial projections) needs 100 AI credits.', link: '/dashboard/wallet' }),

  // AI copilot & agents
  e('copilot.ideas_ready', 'AI copilot & agents', 'Business ideas ready', 'success', ['inapp', 'email', 'push'], 'founder', { title: 'Your business ideas are ready', body: 'Pick one and the Launch Copilot will build the rest of your raise.', link: '/dashboard/copilot' }),
  e('copilot.raise_ready', 'AI copilot & agents', 'Raise ready to review', 'success', ['inapp', 'email', 'push'], 'founder', { title: 'Your raise is ready to review', body: 'The Launch Copilot has prepared your full raise and its risk assessment. Add a picture, review it and submit when you are happy.', link: '/dashboard/copilot' }),
  e('agent.user_notice', 'AI copilot & agents', 'Message from an AI agent', 'info', ['inapp', 'email'], 'user', { title: 'New opportunity in Renewable Energy', body: 'Atlas Wind Partners matches the sectors you follow.', link: '/projects' }),
  e('agent.staff_alert', 'AI copilot & agents', 'AI agent needs a person', 'critical', ['inapp', 'email'], 'staff', { title: 'Operations: 2 payouts are waiting', body: 'Two funded raises are waiting for founders to connect payout accounts.', link: '/dashboard/admin/ai' }),

  // Bank linking
  e('bank.reconnect_needed', 'Bank linking', 'Reconnect your bank', 'warning', ['inapp', 'email'], 'user', { title: 'Reconnect your bank', body: 'Your link to First Platypus Bank needs you to sign in again.', link: '/dashboard/account' }),
  e('bank.access_revoked', 'Bank linking', 'Bank access withdrawn', 'warning', ['inapp', 'email'], 'user', { title: 'Bank link removed', body: 'Access to First Platypus Bank was withdrawn at your bank.', link: '/dashboard/account' }, true),
];

export const EVENT_KEYS = EVENTS.map((x) => x.key);
export type EventKey = (typeof EVENTS)[number]['key'];
export const eventDef = (key: string) => EVENTS.find((x) => x.key === key);

/** A user's choices: category -> channel -> on/off. Unset means on, except opt-in channels. */
export type NotificationPrefs = Record<string, Partial<Record<Channel, boolean>>>;

/**
 * The channels an event goes to for a user with these choices. In-app always;
 * mandatory events ignore opt-outs but never force opt-in channels.
 */
export function channelsFor(ev: CommsEvent, prefs: NotificationPrefs | null | undefined): { channel: Channel; optedOut: boolean }[] {
  const mine = prefs?.[ev.category] ?? {};
  return ev.channels.map((channel) => {
    if (channel === 'inapp') return { channel, optedOut: false };
    if (OPT_IN_CHANNELS.includes(channel)) return { channel, optedOut: mine[channel] !== true };
    return { channel, optedOut: !ev.mandatory && mine[channel] === false };
  });
}
