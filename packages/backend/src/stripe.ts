import Stripe from "stripe";

let stripeClient: Stripe | null = null;

/** True when a Stripe secret key is configured. */
export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/**
 * Lazily creates the Stripe client so the app can build and run without a
 * key. Throws a clear error only when a Stripe call is actually made.
 */
export function getStripe(): Stripe {
  if (!stripeClient) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error("Stripe is not configured: set STRIPE_SECRET_KEY.");
    }
    stripeClient = new Stripe(key, { apiVersion: "2024-06-20" });
  }
  return stripeClient;
}

/** Proxy so existing `stripe.x.y()` call sites keep working. */
export const stripe = new Proxy({} as Stripe, {
  get(_target, prop) {
    return Reflect.get(getStripe(), prop);
  },
});
