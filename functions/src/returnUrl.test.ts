import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateReturnUrl } from "./returnUrl";

const DEV_OPTS = {
  allowHttpLocalhostDev: true,
} as const;

const PROD_OPTS = {
  allowHttpLocalhostDev: false,
} as const;

describe("validateReturnUrl", () => {
  it("accepts the exact allowed dev origin", () => {
    const result = validateReturnUrl("http://localhost:3000/", DEV_OPTS);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.url.origin, "http://localhost:3000");
    }
  });

  it("rejects http://localhost:3000@evil.com (open redirect)", () => {
    const result = validateReturnUrl("http://localhost:3000@evil.com/", DEV_OPTS);
    assert.equal(result.ok, false);
  });

  it("rejects encoded credential smuggling hosts", () => {
    const result = validateReturnUrl("http://localhost:3000%2f@evil.com", DEV_OPTS);
    assert.equal(result.ok, false);
  });

  it("rejects http://localhost:30001 (suffix host)", () => {
    const result = validateReturnUrl("http://localhost:30001/", DEV_OPTS);
    assert.equal(result.ok, false);
  });

  it("rejects http URLs on production Firebase origins", () => {
    const result = validateReturnUrl(
      "http://numera-481417.web.app/",
      PROD_OPTS,
    );
    assert.equal(result.ok, false);
  });

  it("rejects malformed URLs", () => {
    const result = validateReturnUrl("not-a-url", DEV_OPTS);
    assert.equal(result.ok, false);
  });

  it("accepts exact Firebase Hosting production origin with path", () => {
    const result = validateReturnUrl(
      "https://numera-481417.web.app/dashboard",
      PROD_OPTS,
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.url.origin, "https://numera-481417.web.app");
    }
  });

  it("accepts exact firebaseapp.com production origin", () => {
    const result = validateReturnUrl(
      "https://numera-481417.firebaseapp.com/",
      PROD_OPTS,
    );
    assert.equal(result.ok, true);
  });
});