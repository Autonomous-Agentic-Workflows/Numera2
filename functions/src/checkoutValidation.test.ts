import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type Stripe from "stripe";
import { evaluateCheckoutSessionForProGrant } from "./checkoutValidation";

const PRICE_ID = "price_test_numera_pro";
const config = {
  configuredPriceId: PRICE_ID,
  allowNoPaymentRequired: false,
};

function validSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
): Stripe.Checkout.Session {
  return {
    id: "cs_test",
    object: "checkout.session",
    mode: "subscription",
    payment_status: "paid",
    client_reference_id: "user_1",
    metadata: { uid: "user_1" },
    line_items: {
      data: [{ price: { id: PRICE_ID } }],
    },
    ...overrides,
  } as Stripe.Checkout.Session;
}

describe("evaluateCheckoutSessionForProGrant", () => {
  it("grants for paid subscription session with matching price and uid binding", () => {
    const decision = evaluateCheckoutSessionForProGrant(validSession(), config);
    assert.equal(decision.grant, true);
    if (decision.grant) {
      assert.equal(decision.uid, "user_1");
    }
  });

  it("rejects one-time payment mode", () => {
    const decision = evaluateCheckoutSessionForProGrant(
      validSession({ mode: "payment" }),
      config,
    );
    assert.equal(decision.grant, false);
    if (!decision.grant) {
      assert.equal(decision.reason, "wrong_mode");
    }
  });

  it("rejects unpaid subscription session", () => {
    const decision = evaluateCheckoutSessionForProGrant(
      validSession({ payment_status: "unpaid" }),
      config,
    );
    assert.equal(decision.grant, false);
    if (!decision.grant) {
      assert.equal(decision.reason, "unpaid");
    }
  });

  it("rejects no_payment_required when STRIPE_ALLOW_NO_PAYMENT_REQUIRED is off", () => {
    const decision = evaluateCheckoutSessionForProGrant(
      validSession({ payment_status: "no_payment_required" }),
      config,
    );
    assert.equal(decision.grant, false);
    if (!decision.grant) {
      assert.equal(decision.reason, "unpaid");
    }
  });

  it("rejects wrong Stripe price id", () => {
    const decision = evaluateCheckoutSessionForProGrant(
      validSession({
        line_items: { data: [{ price: { id: "price_wrong" } }] },
      }),
      config,
    );
    assert.equal(decision.grant, false);
    if (!decision.grant) {
      assert.equal(decision.reason, "wrong_price");
    }
  });
});