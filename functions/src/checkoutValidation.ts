import type Stripe from "stripe";
import type { WebhookEntitlementConfig } from "./webhookEntitlementConfig";

export type CheckoutGrantRejectReason =
  | "missing_uid_binding"
  | "uid_mismatch"
  | "wrong_mode"
  | "unpaid"
  | "wrong_price"
  | "missing_price_config";

export type CheckoutGrantDecision =
  | { grant: true; uid: string }
  | { grant: false; reason: CheckoutGrantRejectReason };

export function resolveCheckoutUid(
  session: Stripe.Checkout.Session,
): string | null {
  const ref = session.client_reference_id;
  const metaUid =
    typeof session.metadata?.uid === "string" ? session.metadata.uid : null;
  if (!ref || !metaUid || ref !== metaUid) {
    return null;
  }
  return ref;
}

export function sessionLineItemPriceIds(
  session: Stripe.Checkout.Session,
): string[] {
  const items = session.line_items?.data ?? [];
  const ids: string[] = [];
  for (const item of items) {
    const priceId = item.price?.id;
    if (typeof priceId === "string") {
      ids.push(priceId);
    }
  }
  return ids;
}

export function paymentStatusAllowsGrant(
  paymentStatus: Stripe.Checkout.Session.PaymentStatus,
  allowNoPaymentRequired: boolean,
): boolean {
  if (paymentStatus === "paid") {
    return true;
  }
  if (paymentStatus === "no_payment_required" && allowNoPaymentRequired) {
    return true;
  }
  return false;
}

export function evaluateCheckoutSessionForProGrant(
  session: Stripe.Checkout.Session,
  config: WebhookEntitlementConfig,
): CheckoutGrantDecision {
  const uid = resolveCheckoutUid(session);
  if (!uid) {
    const ref = session.client_reference_id;
    const metaUid =
      typeof session.metadata?.uid === "string" ? session.metadata.uid : null;
    if (!ref || !metaUid) {
      return { grant: false, reason: "missing_uid_binding" };
    }
    return { grant: false, reason: "uid_mismatch" };
  }

  if (session.mode !== "subscription") {
    return { grant: false, reason: "wrong_mode" };
  }

  if (
    !paymentStatusAllowsGrant(
      session.payment_status,
      config.allowNoPaymentRequired,
    )
  ) {
    return { grant: false, reason: "unpaid" };
  }

  if (!config.configuredPriceId) {
    return { grant: false, reason: "missing_price_config" };
  }

  const priceIds = sessionLineItemPriceIds(session);
  if (!priceIds.includes(config.configuredPriceId)) {
    return { grant: false, reason: "wrong_price" };
  }

  return { grant: true, uid };
}