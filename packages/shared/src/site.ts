/** The platform's public address. NEXT_PUBLIC_BASE_URL overrides it (e.g. http://localhost:3000 in development). */
export const PRODUCTION_DOMAIN = '3jncrowdfunding.com';

export const siteUrl = () => (process.env.NEXT_PUBLIC_BASE_URL || `https://${PRODUCTION_DOMAIN}`).trim().replace(/\/+$/, '');

/** Contact addresses. Aliases can all deliver to the info@ inbox; change them here only. */
export const CONTACTS = [
  { key: 'general', email: `info@${PRODUCTION_DOMAIN}`, label: 'General', for: 'Anything else, and if you are not sure where to write.' },
  { key: 'investors', email: `investors@${PRODUCTION_DOMAIN}`, label: 'Investors', for: 'Investing, your portfolio, revenue-share payments and refunds.' },
  { key: 'founders', email: `founders@${PRODUCTION_DOMAIN}`, label: 'Founders', for: 'Raising money, your listing, the AI tools and payouts.' },
  { key: 'support', email: `support@${PRODUCTION_DOMAIN}`, label: 'Support', for: 'Signing in, your account and anything not working.' },
  { key: 'compliance', email: `compliance@${PRODUCTION_DOMAIN}`, label: 'Compliance', for: 'Identity checks, complaints and regulatory questions.' },
  { key: 'partners', email: `partners@${PRODUCTION_DOMAIN}`, label: 'Partners and press', for: 'Partnerships, institutions and media.' },
] as const;

export const contactEmail = (key: (typeof CONTACTS)[number]['key']) => CONTACTS.find((c) => c.key === key)!.email;
