/**
 * @fileOverview Plaid Jurisdiction Support Helper.
 */

export function isPlaidSupported(countryCode: string): boolean {
    // List of countries with reliable Plaid node connectivity
    const supported = ['US', 'CA', 'GB', 'FR', 'IE', 'NL', 'ES'];
    return supported.includes(countryCode.toUpperCase());
}
