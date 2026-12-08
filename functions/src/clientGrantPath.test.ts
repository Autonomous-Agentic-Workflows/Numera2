import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";

const srcRoot = path.resolve(__dirname, "../../src");

function readSrc(relative: string): string {
  return readFileSync(path.join(srcRoot, relative), "utf8");
}

describe("client Pro grant paths", () => {
  it("src/App.tsx does not grant Pro from localStorage or payment_success", () => {
    const app = readSrc("App.tsx");
    assert.doesNotMatch(app, /numera_pro_status/);
    assert.doesNotMatch(app, /setIsPro\(true\)/);
    assert.doesNotMatch(app, /payment_success['"]?\s*===\s*['"]true['"].*setIsPro/s);
    assert.doesNotMatch(app, /localStorage.*pro/i);
    assert.match(app, /fetchServerProEntitlement/);
  });

  it("paymentService does not open a static Payment Link for grants", () => {
    const payment = readSrc("services/paymentService.ts");
    assert.doesNotMatch(payment, /buy\.stripe\.com/);
    assert.doesNotMatch(payment, /window\.open/);
    assert.match(payment, /createStripeCheckoutSession|checkout/i);
  });

  it("entitlementService does not read localStorage for Pro", () => {
    const ent = readSrc("services/entitlementService.ts");
    assert.doesNotMatch(ent, /localStorage\.(get|set)Item/);
    assert.doesNotMatch(ent, /numera_pro/);
  });
});