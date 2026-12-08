/**
 * Exact-origin allowlist for CORS and Stripe returnUrl (no shared-host suffix matching).
 * Production: https://numera-481417.web.app and https://numera-481417.firebaseapp.com only.
 * Additional deploy targets (Hostinger, Base44, custom domains) must be listed explicitly in
 * Firebase env `ALLOWED_ORIGINS` as comma-separated bare https origins (see normalizeAllowedOriginEntry).
 */

export const EXACT_HTTPS_ORIGINS: readonly string[] = [
  "https://numera-481417.web.app",
  "https://numera-481417.firebaseapp.com",
];

const DEV_HTTP_ORIGINS: readonly string[] = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
];

export interface ReturnUrlValidationOptions {
  allowHttpLocalhostDev: boolean;
}

/** Validates one ALLOWED_ORIGINS token; returns normalized origin or null. */
export function normalizeAllowedOriginEntry(entry: string): string | null {
  const trimmed = entry.trim();
  if (!trimmed) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "https:") {
    return null;
  }
  if (url.username !== "" || url.password !== "") {
    return null;
  }
  if (url.search !== "" || url.hash !== "") {
    return null;
  }
  const path = url.pathname;
  if (path !== "" && path !== "/") {
    return null;
  }

  return url.origin;
}

function buildAllowedHttpsOriginSet(): Set<string> {
  const allowed = new Set<string>(EXACT_HTTPS_ORIGINS);
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw) {
    return allowed;
  }

  for (const part of raw.split(",")) {
    const normalized = normalizeAllowedOriginEntry(part);
    if (normalized) {
      allowed.add(normalized);
    }
  }
  return allowed;
}

export function isExactAllowedHttpsOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }

  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") {
    return false;
  }

  return buildAllowedHttpsOriginSet().has(url.origin);
}

/** Missing Origin is allowed (same as f48ae3c createOriginCors allowlist behavior). */
export function isAllowedCorsOrigin(
  origin: string | undefined,
  isProduction: boolean,
): boolean {
  if (!origin) {
    return true;
  }
  if (!isProduction && DEV_HTTP_ORIGINS.includes(origin)) {
    return true;
  }
  return isExactAllowedHttpsOrigin(origin);
}

export function isAllowedReturnUrlOrigin(
  origin: string,
  options: ReturnUrlValidationOptions,
): boolean {
  if (
    options.allowHttpLocalhostDev &&
    origin === "http://localhost:3000"
  ) {
    return true;
  }
  return isExactAllowedHttpsOrigin(origin);
}

export function buildReturnUrlValidationOptions(
  isProduction: boolean,
): ReturnUrlValidationOptions {
  return { allowHttpLocalhostDev: !isProduction };
}