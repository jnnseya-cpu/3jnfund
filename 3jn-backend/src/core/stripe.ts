
import Stripe from "stripe";
import { getSecret } from "./secrets";
import { NodeGuard } from "./node-guard";

let stripeSingleton: Stripe;

/**
 * @fileOverview Institutional Stripe Factory.
 * Enforces nodal guarding to prevent cross-env capital transit.
 */
export async function getStripe() {
    if (!stripeSingleton) {
        const stripeSecretKey = await getSecret("STRIPE_SECRET_KEY");
        if (!stripeSecretKey) {
            throw new Error("STRIPE_SECRET_KEY secret not found in Secret Manager.");
        }

        // Governance Check
        NodeGuard.validateStripeKey(stripeSecretKey);

        stripeSingleton = new Stripe(stripeSecretKey, {
            apiVersion: "2024-06-20",
        });
    }
    return stripeSingleton;
}
