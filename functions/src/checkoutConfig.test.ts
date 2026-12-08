import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { requireConfiguredStripePriceId } from "./checkoutConfig";

describe("requireConfiguredStripePriceId", () => {
  it("returns 503 when STRIPE_PRICE_ID is unset", () => {
    const result = requireConfiguredStripePriceId("");
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 503);
      assert.match(result.error, /STRIPE_PRICE_ID/);
    }
  });

  it("returns trimmed price id when configured", () => {
    const result = requireConfiguredStripePriceId("  price_test_123  ");
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.priceId, "price_test_123");
    }
  });
});