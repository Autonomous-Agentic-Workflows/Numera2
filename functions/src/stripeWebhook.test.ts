import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Stripe from "stripe";
import { verifyStripeWebhook } from "./stripeWebhook";

const FAKE_WHSEC = "whsec_test_secret_for_unit_tests_only";
const stripe = new Stripe("sk_test_fake", { apiVersion: "2023-10-16" });

function signedPayload(payload: string, secret = FAKE_WHSEC) {
  const header = stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });
  return { payload, header };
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