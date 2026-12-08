/**
 * CORS + Stripe returnUrl origin policy for Numera frontends on Firebase Hosting,
 * Hostinger Website Builder, Base44, AI Studio / Cloud deploy targets, and custom domains.
 *
 * Add one-off origins via Firebase secret/env `ALLOWED_ORIGINS` (comma-separated full origins).
 */

export const EXACT_HTTPS_ORIGINS: readonly string[] = [
  "https://numera-481417.web.app",
  "https://numera-481417.firebaseapp.com",
];

/** HTTPS host suffixes for known multi-tenant deploy platforms (not open redirects to arbitrary hosts). */
export const TRUSTED_HTTPS_HOST_SUFFIXES: readonly string[] = [
  "web.app",
  "firebaseapp.com",
  "hostingersite.com",
  "base44.app",
  "base44.io",
  "base44.com",
  "wixsite.com",
  "wixstudio.io",
  "pages.dev",
  "netlify.app",
  "vercel.app",
  "github.io",
  "googleusercontent.com",
  "run.app",
  "appspot.com",
  "cloudfunctions.net",
];

export interface ReturnUrlValidationOptions {
  allowHttpLocalhostDev: boolean;
}

function parseExtraOriginsFromEnv(): string[] {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function hostMatchesSuffix(hostname: string, suffix: string): boolean {
  const host = hostname.toLowerCase();
  const bare = suffix.startsWith(".") ? suffix.slice(1) : suffix;
  return host === bare || host.endsWith(`.${bare}`);
}

export function isTrustedHttpsOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }

  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") {
    return false;
  }

  const exact = new Set([...EXACT_HTTPS_ORIGINS, ...parseExtraOriginsFromEnv()]);
  if (exact.has(url.origin)) {
    return true;
  }

  return TRUSTED_HTTPS_HOST_SUFFIXES.some((suffix) =>
    hostMatchesSuffix(url.hostname, suffix),
  );
}

export function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) {
    return true;
  }
  if (origin === "http://localhost:3000" || origin === "http://localhost:5173") {
    return true;
  }
  if (origin === "http://127.0.0.1:3000" || origin === "http://127.0.0.1:5173") {
    return true;
  }
  return isTrustedHttpsOrigin(origin);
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
  return isTrustedHttpsOrigin(origin);
}

export function buildReturnUrlValidationOptions(
  isProduction: boolean,
): ReturnUrlValidationOptions {
  return { allowHttpLocalhostDev: !isProduction };
}