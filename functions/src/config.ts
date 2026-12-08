import { defineSecret, defineString } from "firebase-functions/params";

/** Documented default: set via `firebase functions:config` / params before production deploy. */
export const appOriginParam = defineString("APP_ORIGIN", {
  default: "",
  description:
    "Production web app origin (scheme + host + port), e.g. https://your-project.web.app",
});

export const stripeSecretKey = defineSecret("STRIPE_SECRET_KEY");
export const stripeWebhookSecret = defineSecret("STRIPE_WEBHOOK_SECRET");
export const apiKeySecret = defineSecret("API_KEY");

/** Stripe webhook signature tolerance (seconds). */
export const STRIPE_WEBHOOK_TOLERANCE_SEC = 300;

export function resolveAllowedOrigins(nodeEnv: string | undefined): string[] {
  const isProduction = nodeEnv === "production";
  const appOrigin = appOriginParam.value().trim();
  const httpsOrigins = appOrigin ? [appOrigin] : [];
  if (isProduction) {
    return [...httpsOrigins];
  }
  return ["http://localhost:3000", ...httpsOrigins];
}

export function returnUrlValidationOptions(allowedOrigins: readonly string[]) {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    allowedOrigins,
    allowHttpLocalhostDev: !isProduction,
  } as const;
}