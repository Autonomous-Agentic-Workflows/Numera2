import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const rulesPath = path.resolve(__dirname, "../../firestore.rules");

describe("firestore.rules", () => {
  it("allows users to read only their entitlement and denies client writes", () => {
    const rules = readFileSync(rulesPath, "utf8");
    assert.match(rules, /match \/entitlements\/\{uid\}/);
    assert.match(rules, /request\.auth\.uid == uid/);
    assert.match(rules, /allow write: if false/);
    assert.match(rules, /stripe_events/);
  });
});