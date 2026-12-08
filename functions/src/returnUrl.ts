export interface ReturnUrlValidationOptions {
  /** Exact allowed origins (scheme + host + port), e.g. https://app.example.com */
  allowedOrigins: readonly string[];
  /** When true, permits http://localhost:3000 only (dev). */
  allowHttpLocalhostDev: boolean;
}

export type ReturnUrlValidationResult =
  | { ok: true; url: URL }
  | { ok: false };

export function validateReturnUrl(
  returnUrl: string,
  options: ReturnUrlValidationOptions,
): ReturnUrlValidationResult {
  let url: URL;
  try {
    url = new URL(returnUrl);
  } catch {
    return { ok: false };
  }

  if (url.username !== "" || url.password !== "") {
    return { ok: false };
  }

  const allowed = new Set(options.allowedOrigins);
  if (!allowed.has(url.origin)) {
    return { ok: false };
  }

  if (url.protocol === "https:") {
    return { ok: true, url };
  }

  if (
    options.allowHttpLocalhostDev &&
    url.protocol === "http:" &&
    url.origin === "http://localhost:3000"
  ) {
    return { ok: true, url };
  }

  return { ok: false };
}

export function buildCheckoutRedirectUrls(validated: URL): {
  successUrl: string;
  cancelUrl: string;
} {
  const path = validated.pathname && validated.pathname !== "/" ? validated.pathname : "";
  const base = `${validated.origin}${path}`;
  return {
    successUrl: `${base}?session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: base,
  };
}