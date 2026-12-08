import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAllowedCorsOrigin,
  isTrustedHttpsOrigin,
} from "./allowedOrigins";

describe("allowedOrigins", () => {
  it("allows Firebase Hosting and firebaseapp.com deploy origins", () => {
    assert.equal(
      isTrustedHttpsOrigin("https://numera-481417.web.app"),
      true,
    );
    assert.equal(
      isTrustedHttpsOrigin("https://numera-481417.firebaseapp.com"),
      true,
    );
  });

  it("allows Hostinger, Base44, and common builder / AI deploy host suffixes", () => {
    assert.equal(isTrustedHttpsOrigin("https://mysite.hostingersite.com"), true);
    assert.equal(isTrustedHttpsOrigin("https://app.base44.app"), true);
    assert.equal(isTrustedHttpsOrigin("https://preview.pages.dev"), true);
    assert.equal(isTrustedHttpsOrigin("https://branch.vercel.app"), true);
  });

  it("rejects untrusted https origins", () => {
    assert.equal(isTrustedHttpsOrigin("https://evil.com"), false);
    assert.equal(isTrustedHttpsOrigin("http://numera-481417.web.app"), false);
  });

  it("allows local Vite and dev server origins for CORS", () => {
    assert.equal(isAllowedCorsOrigin("http://localhost:3000"), true);
    assert.equal(isAllowedCorsOrigin("http://localhost:5173"), true);
    assert.equal(isAllowedCorsOrigin("https://numera-481417.web.app"), true);
    assert.equal(isAllowedCorsOrigin("https://evil.com"), false);
  });
});