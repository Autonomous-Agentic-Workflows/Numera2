import type { Request, Response } from "express";
import type Stripe from "stripe";
import type { Firestore } from "firebase-admin/firestore";
import { STRIPE_WEBHOOK_TOLERANCE_SEC } from "./config";
import {
  processVerifiedStripeWebhookEvent,
} from "./stripeEventProcessor";
import type { WebhookEntitlementConfig } from "./webhookEntitlementConfig";

export type WebhookVerifyResult =
  | { ok: true; event: Stripe.Event }
  | { ok: false; status: 400 | 503; body: string };

export function verifyStripeWebhook(
  stripe: Stripe,
  rawBody: Buffer | string | undefined,
  signatureHeader: string | string[] | undefined,
  webhookSecret: string | undefined,
): WebhookVerifyResult {
  if (!webhookSecret) {
    return { ok: false, status: 503, body: "Service unavailable" };
  }

  if (!rawBody || !signatureHeader || Array.isArray(signatureHeader)) {
    return { ok: false, status: 400, body: "Bad request" };
  }

  try {
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signatureHeader,
      webhookSecret,
      STRIPE_WEBHOOK_TOLERANCE_SEC,
    );
    return { ok: true, event };
  } catch {
    return { ok: false, status: 400, body: "Bad request" };
  }
}

type RawRequest = Request & { rawBody?: Buffer };

export async function handleStripeWebhookHttp(
  request: RawRequest,
  response: Response,
  deps: {
    stripe: Stripe;
    webhookSecret: string | undefined;
    db: Firestore;
    config: WebhookEntitlementConfig;
  },
): Promise<void> {
  if (request.method !== "POST") {
    response.status(405).send("Method Not Allowed");
    return;
  }

  const verified = verifyStripeWebhook(
    deps.stripe,
    request.rawBody ?? undefined,
    request.headers["stripe-signature"],
    deps.webhookSecret,
  );

  if (!verified.ok) {
    response.status(verified.status).send(verified.body);
    return;
  }

  const result = await processVerifiedStripeWebhookEvent(
    deps.db,
    deps.stripe,
    verified.event,
    deps.config,
  );
  response.status(result.status).send(result.body);
}

// Re-export for tests that import the processor entrypoint from this module.
export { processVerifiedStripeWebhookEvent as processVerifiedStripeWebhook } from "./stripeEventProcessor";