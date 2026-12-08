import { defineString } from "firebase-functions/params";

/** Stripe Price ID for Numera Pro (set in dashboard; not a secret). */
export const stripePriceIdParam = defineString("STRIPE_PRICE_ID", {
  default: "",
  description: "Stripe Price ID for the Pro subscription line item",
});

/**
 * When true, checkout.session.completed with payment_status no_payment_required may grant Pro (trials).
 * Defaults to false.
 */
export const stripeAllowNoPaymentRequiredParam = defineString(
  "STRIPE_ALLOW_NO_PAYMENT_REQUIRED",
  {
    default: "false",
    description: "Allow no_payment_required checkout sessions when true",
  },
);

export interface WebhookEntitlementConfig {
  configuredPriceId: string;
  allowNoPaymentRequired: boolean;
}

export function loadWebhookEntitlementConfig(): WebhookEntitlementConfig {
  return {
    configuredPriceId: stripePriceIdParam.value().trim(),
    allowNoPaymentRequired:
      stripeAllowNoPaymentRequiredParam.value().toLowerCase() === "true",
  };
}