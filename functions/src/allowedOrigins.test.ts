import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  isAllowedCorsOrigin,
  isExactAllowedHttpsOrigin,
  normalizeAllowedOriginEntry,
} from "./allowedOrigins";
import { validateReturnUrl } from "./returnUrl";

const ENV_KEY = "ALLOWED_ORIGINS";
let savedEnv: string | undefined;

afterEach(() => {
  if (savedEnv === undefined) {
    delete process.env[ENV_KEY];
  } else {
    process.env[ENV_KEY] = savedEnv;
  }
  savedEnv = undefined;
});

function withExtraOrigins(value: string | undefined, run: () => void): void {
  savedEnv = process.env[ENV_KEY];
  if (value === undefined) {
    delete process.env[ENV_KEY];
  } else {
    process.env[ENV_KEY] = value;
  }
  run();
}

const PROD_OPTS = { allowHttpLocalhostDev: false } as const;
const DEV_OPTS = { allowHttpLocalhostDev: true } as const;

const SHARED_HOST_ATTACKS = [
  "https://attacker.web.app",
  "https://attacker.vercel.app",
  "https://x.github.io",
  "https://mysite.hostingersite.com",
  "https://app.base44.app",
];

const LOOKALIKES = [
  "https://evilweb.app",
  "https://web.app.evil.com",
];

describe("allowedOrigins exact match", () => {
  it("allows the two Firebase Hosting origins", () => {
    assert.equal(isExactAllowedHttpsOrigin("https://numera-481417.web.app"), true);
    assert.equal(
      isExactAllowedHttpsOrigin("https://numera-481417.firebaseapp.com"),
      true,
    );
  });

  it("rejects shared-platform tenant origins (exact match only)", () => {
    for (const origin of [...SHARED_HOST_ATTACKS, ...LOOKALIKES]) {
      assert.equal(isExactAllowedHttpsOrigin(origin), false, origin);
    }
  });

  it("rejects non-default port, trailing dot, and leading-dot host tricks", () => {
    assert.equal(
      isExactAllowedHttpsOrigin("https://numera-481417.web.app:8443"),
      false,
    );
    assert.equal(
      isExactAllowedHttpsOrigin("https://numera-481417.web.app."),
      false,
    );
    assert.equal(
      isExactAllowedHttpsOrigin("https://.numera-481417.web.app"),
      false,
    );
  });

  it("rejects userinfo and credential smuggling on allowed hosts", () => {
    assert.equal(
      isExactAllowedHttpsOrigin("https://user:pass@numera-481417.web.app"),
      false,
    );
    assert.equal(
      validateReturnUrl(
        "https://user:pass@numera-481417.web.app/",
        PROD_OPTS,
      ).ok,
      false,
    );
    assert.equal(
      validateReturnUrl(
        "https://numera-481417.web.app%2f@evil.com/",
        PROD_OPTS,
      ).ok,
      false,
    );
  });

  it("CORS in production rejects localhost and shared-host origins", () => {
    assert.equal(isAllowedCorsOrigin(undefined, true), true);
    assert.equal(isAllowedCorsOrigin("http://localhost:3000", true), false);
    assert.equal(isAllowedCorsOrigin("http://127.0.0.1:5173", true), false);
    assert.equal(
      isAllowedCorsOrigin("https://numera-481417.web.app", true),
      true,
    );
    assert.equal(isAllowedCorsOrigin("https://attacker.web.app", true), false);
  });

  it("CORS in dev allows localhost and 127.0.0.1 on ports 3000 and 5173", () => {
    assert.equal(isAllowedCorsOrigin("http://localhost:3000", false), true);
    assert.equal(isAllowedCorsOrigin("http://localhost:5173", false), true);
    assert.equal(isAllowedCorsOrigin("http://127.0.0.1:3000", false), true);
    assert.equal(isAllowedCorsOrigin("https://attacker.vercel.app", false), false);
  });

  it("returnUrl rejects shared-host origins in production", () => {
    for (const url of SHARED_HOST_ATTACKS) {
      assert.equal(validateReturnUrl(`${url}/`, PROD_OPTS).ok, false, url);
    }
  });
});

describe("normalizeAllowedOriginEntry / ALLOWED_ORIGINS", () => {
  it("accepts valid https bare origins", () => {
    assert.equal(
      normalizeAllowedOriginEntry("https://shop.example.com"),
      "https://shop.example.com",
    );
    assert.equal(
      normalizeAllowedOriginEntry("  https://shop.example.com/  "),
      "https://shop.example.com",
    );
  });

  it("rejects http, userinfo, path, query, and garbage tokens", () => {
    assert.equal(normalizeAllowedOriginEntry("http://shop.example.com"), null);
    assert.equal(
      normalizeAllowedOriginEntry("https://user:pass@shop.example.com"),
      null,
    );
    assert.equal(
      normalizeAllowedOriginEntry("https://shop.example.com/path"),
      null,
    );
    assert.equal(
      normalizeAllowedOriginEntry("https://shop.example.com?x=1"),
      null,
    );
    assert.equal(normalizeAllowedOriginEntry("not-a-url"), null);
  });

  it("uses only validated ALLOWED_ORIGINS entries at runtime", () => {
    withExtraOrigins(
      "http://bad.com,https://user:pass@evil.com,https://x.com/path?q=1,garbage,https://custom.hostingersite.com",
      () => {
        assert.equal(
          isExactAllowedHttpsOrigin("https://custom.hostingersite.com"),
          true,
        );
        assert.equal(isExactAllowedHttpsOrigin("https://x.com"), false);
        assert.equal(isExactAllowedHttpsOrigin("https://bad.com"), false);
      },
    );
  });
});