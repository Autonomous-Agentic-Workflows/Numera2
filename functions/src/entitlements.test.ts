import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type Stripe from "stripe";
import {
  applyCheckoutSessionCompleted,
  applySubscriptionDeleted,
  applyInvoicePaymentFailed,
  type EntitlementWriter,
} from "./entitlements";

function recordingWriter(): EntitlementWriter & {
  records: Array<{ uid: string; patch: Record<string, unknown> }>;
} {
  const records: Array<{ uid: string; patch: Record<string, unknown> }> = [];
  return {
    records,
    async claimStripeEvent() {
      return true;
    },
    async writeEntitlement(uid, data) {
      records.push({ uid, patch: data as Record<string, unknown> });
    },
    async resolveUidFromCustomer() {
      return "uid_from_customer";
    },
    async resolveUidFromSubscription() {
      return "uid_from_sub";
    },
    async mapCustomerToUid() {},
    async mapSubscriptionToUid() {},
  };
}

describe("entitlement application", () => {
  it("does not write without a bound uid on checkout", async () => {
    const writer = recordingWriter();
    await applyCheckoutSessionCompleted(writer, {
      id: "cs_x",
      object: "checkout.session",
    } as Stripe.Checkout.Session);
    assert.equal(writer.records.length, 0);
  });

  it("grants Pro on verified checkout.session.completed", async () => {
    const writer = recordingWriter();
    await applyCheckoutSessionCompleted(writer, {
      id: "cs_ok",
      object: "checkout.session",
      client_reference_id: "user_1",
      metadata: { uid: "user_1" },
      customer: "cus_1",
      subscription: "sub_1",
    } as Stripe.Checkout.Session);
    assert.equal(writer.records.length, 1);
    assert.equal(writer.records[0]?.uid, "user_1");
    assert.equal(writer.records[0]?.patch.isPro, true);
  });

  it("revokes on subscription deleted", async () => {
    const writer = recordingWriter();
    await applySubscriptionDeleted(writer, {
      id: "sub_del",
      object: "subscription",
      status: "canceled",
      customer: "cus_1",
      current_period_end: 1_700_000_000,
    } as Stripe.Subscription);
    assert.equal(writer.records[0]?.patch.isPro, false);
    assert.equal(writer.records[0]?.patch.status, "canceled");
  });

  it("flags past_due on invoice.payment_failed", async () => {
    const writer = recordingWriter();
    await applyInvoicePaymentFailed(writer, {
      id: "in_1",
      object: "invoice",
      customer: "cus_1",
      subscription: "sub_1",
    } as Stripe.Invoice);
    assert.equal(writer.records[0]?.patch.isPro, false);
    assert.equal(writer.records[0]?.patch.status, "past_due");
  });
});