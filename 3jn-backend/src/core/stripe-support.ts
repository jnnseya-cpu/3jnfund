/**
 * @fileOverview Stripe Jurisdiction Support Helper.
 */

export async function isStripeSupported(countryCode: string): Promise<boolean> {
    // List of countries where Stripe Connect Express/Standard is fully operational
    const supported = ['US', 'GB', 'CA', 'FR', 'DE', 'IE', 'AU', 'SG', 'NZ'];
    return supported.includes(countryCode.toUpperCase());
}
