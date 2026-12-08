import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type Stripe from "stripe";
import {
  buildInvoicePaymentFailedPlan,
  buildSubscriptionPlan,
} from "./stripeEventProcessor";

const config = {
  configuredPriceId: "price_test_numera_pro",
  allowNoPaymentRequired: false,
};

describe("subscription entitlement patches", () => {
  it("revokes on subscription deleted plan", () => {
    const plan = buildSubscriptionPlan(
      { id: "evt", created: 200, type: "customer.subscription.deleted" } as Stripe.Event,
      {
        id: "sub_del",
        object: "subscription",
        status: "canceled",
        customer: "cus_1",
        current_period_end: 1_700_000_000,
      } as Stripe.Subscription,
      "user_1",
      config,
    );
    assert.equal(plan.entitlementPatch?.isPro, false);
    assert.equal(plan.entitlementPatch?.status, "canceled");
  });

  it("flags past_due on invoice.payment_failed plan", () => {
    const plan = buildInvoicePaymentFailedPlan(
      { id: "evt", created: 300, type: "invoice.payment_failed" } as Stripe.Event,
      {
        id: "in_1",
        object: "invoice",
        customer: "cus_1",
        subscription: "sub_1",
      } as Stripe.Invoice,
      "user_1",
    );
    assert.equal(plan.entitlementPatch?.isPro, false);
    assert.equal(plan.entitlementPatch?.status, "past_due");
  });
});