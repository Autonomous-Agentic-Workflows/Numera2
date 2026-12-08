import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Stripe from "stripe";
import { verifyStripeWebhook, processVerifiedStripeWebhook } from "./stripeWebhook";
import type { EntitlementWriter } from "./entitlements";

const FAKE_WHSEC = "whsec_test_secret_for_unit_tests_only";
const stripe = new Stripe("sk_test_fake", { apiVersion: "2023-10-16" });

function signedPayload(payload: string, secret = FAKE_WHSEC) {
  const header = stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });
  return { payload, header };
}

function createMockWriter(): EntitlementWriter & {
  grantCount: number;
  claimed: Set<string>;
} {
  const claimed = new Set<string>();
  const writer = {
    claimed,
    grantCount: 0,
    async claimStripeEvent(eventId: string) {
      if (claimed.has(eventId)) {
        return false;
      }
      claimed.add(eventId);
      return true;
    },
    async writeEntitlement() {
      writer.grantCount += 1;
    },
    async resolveUidFromCustomer() {
      return null;
    },
    async resolveUidFromSubscription() {
      return null;
    },
    async mapCustomerToUid() {},
    async mapSubscriptionToUid() {},
  } satisfies EntitlementWriter & { grantCount: number; claimed: Set<string> };
  return writer;
}

describe("verifyStripeWebhook", () => {
  it("returns 503 when webhook secret is unset", () => {
    const { payload, header } = signedPayload('{"id":"evt_1"}');
    const result = verifyStripeWebhook(
      stripe,
      Buffer.from(payload),
      header,
      undefined,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 503);
    }
  });

  it("returns 400 on bad signature without echoing Stripe errors", () => {
    const result = verifyStripeWebhook(
      stripe,
      Buffer.from('{"id":"evt_bad"}'),
      "t=0,v1=invalid",
      FAKE_WHSEC,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 400);
      assert.equal(result.body, "Bad request");
    }
  });

  it("accepts a valid test signature", () => {
    const body = JSON.stringify({
      id: "evt_test_1",
      object: "event",
      type: "checkout.session.completed",
      data: { object: { id: "cs_test" } },
    });
    const { payload, header } = signedPayload(body);
    const result = verifyStripeWebhook(
      stripe,
      Buffer.from(payload),
      header,
      FAKE_WHSEC,
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.event.id, "evt_test_1");
    }
  });
});

describe("processVerifiedStripeWebhook", () => {
  it("does not double-grant on replayed event id", async () => {
    const writer = createMockWriter();
    const event = {
      id: "evt_replay_1",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_1",
          object: "checkout.session",
          client_reference_id: "uid_1",
          metadata: { uid: "uid_1" },
        },
      },
    } as Stripe.Event;

    const first = await processVerifiedStripeWebhook(writer, event);
    assert.equal(first.status, 200);
    const second = await processVerifiedStripeWebhook(writer, event);
    assert.equal(second.status, 409);
    assert.equal(writer.grantCount, 1);
  });
});