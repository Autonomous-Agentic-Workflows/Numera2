import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_BANK_BREAKDOWN_JSON_BYTES,
  validateGeminiInsightRequest,
} from "./geminiInputValidation";

const validCalculations = {
  totalBank: 1,
  totalCredit: 2,
  netBank: 3,
  totalAR: 4,
  totalAP: 5,
  netReceivables: 6,
  bne: 7,
};

describe("validateGeminiInsightRequest", () => {
  it("accepts finite numeric calculations and bounded bankBreakdown", () => {
    const result = validateGeminiInsightRequest({
      calculations: validCalculations,
      bankBreakdown: "Chase: $100",
    });
    assert.equal(result.ok, true);
  });

  it("rejects NaN and non-numeric calculation fields", () => {
    const result = validateGeminiInsightRequest({
      calculations: { ...validCalculations, totalBank: Number.NaN },
      bankBreakdown: "ok",
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 400);
    }
  });

  it("rejects bankBreakdown over 2KB", () => {
    const result = validateGeminiInsightRequest({
      calculations: validCalculations,
      bankBreakdown: "x".repeat(MAX_BANK_BREAKDOWN_JSON_BYTES + 1),
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 400);
      assert.match(result.error, /too large/i);
    }
  });
});