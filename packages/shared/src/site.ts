/** The platform's public address. NEXT_PUBLIC_BASE_URL overrides it (e.g. http://localhost:3000 in development). */
export const PRODUCTION_DOMAIN = '3jncrowdfunding.com';

export const siteUrl = () => (process.env.NEXT_PUBLIC_BASE_URL || `https://${PRODUCTION_DOMAIN}`).trim().replace(/\/+$/, '');
