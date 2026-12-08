import type { Firestore } from "firebase-admin/firestore";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type Stripe from "stripe";

export const ENTITLEMENTS_COLLECTION = "entitlements";
export const STRIPE_EVENTS_COLLECTION = "stripe_events";
export const STRIPE_CUSTOMER_UID_COLLECTION = "stripe_customer_uid";
export const STRIPE_SUBSCRIPTION_UID_COLLECTION = "stripe_subscription_uid";

export type EntitlementStatus =
  | "active"
  | "past_due"
  | "canceled"
  | "inactive";

export interface EntitlementRecord {
  isPro: boolean;
  status: EntitlementStatus;
  stripeCustomerId: string | null;
  subscriptionId: string | null;
  currentPeriodEnd: Timestamp | null;
  updatedAt: Timestamp;
}

export interface EntitlementWriter {
  claimStripeEvent(eventId: string): Promise<boolean>;
  writeEntitlement(uid: string, data: Partial<EntitlementRecord>): Promise<void>;
  resolveUidFromCustomer(customerId: string): Promise<string | null>;
  resolveUidFromSubscription(subscriptionId: string): Promise<string | null>;
  mapCustomerToUid(customerId: string, uid: string): Promise<void>;
  mapSubscriptionToUid(subscriptionId: string, uid: string): Promise<void>;
}

export function createEntitlementWriter(db: Firestore): EntitlementWriter {
  return {
    async claimStripeEvent(eventId: string): Promise<boolean> {
      const ref = db.collection(STRIPE_EVENTS_COLLECTION).doc(eventId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          return false;
        }
        tx.set(ref, {
          processedAt: FieldValue.serverTimestamp(),
        });
        return true;
      });
    },

    async writeEntitlement(
      uid: string,
      data: Partial<EntitlementRecord>,
    ): Promise<void> {
      const ref = db.collection(ENTITLEMENTS_COLLECTION).doc(uid);
      await ref.set(
        {
          ...data,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    },

    async resolveUidFromCustomer(customerId: string): Promise<string | null> {
      const snap = await db
        .collection(STRIPE_CUSTOMER_UID_COLLECTION)
        .doc(customerId)
        .get();
      return (snap.data()?.uid as string | undefined) ?? null;
    },

    async resolveUidFromSubscription(
      subscriptionId: string,
    ): Promise<string | null> {
      const snap = await db
        .collection(STRIPE_SUBSCRIPTION_UID_COLLECTION)
        .doc(subscriptionId)
        .get();
      return (snap.data()?.uid as string | undefined) ?? null;
    },

    async mapCustomerToUid(customerId: string, uid: string): Promise<void> {
      await db.collection(STRIPE_CUSTOMER_UID_COLLECTION).doc(customerId).set({
        uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    },

    async mapSubscriptionToUid(
      subscriptionId: string,
      uid: string,
    ): Promise<void> {
      await db
        .collection(STRIPE_SUBSCRIPTION_UID_COLLECTION)
        .doc(subscriptionId)
        .set({
          uid,
          updatedAt: FieldValue.serverTimestamp(),
        });
    },
  };
}

function periodEndTimestamp(
  unixSeconds: number | null | undefined,
): Timestamp | null {
  if (unixSeconds == null) {
    return null;
  }
  return Timestamp.fromMillis(unixSeconds * 1000);
}

function subscriptionIsPro(status: Stripe.Subscription.Status): boolean {
  return status === "active" || status === "trialing";
}

function subscriptionStatus(
  status: Stripe.Subscription.Status,
): EntitlementStatus {
  switch (status) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "inactive";
  }
}

export async function applyCheckoutSessionCompleted(
  writer: EntitlementWriter,
  session: Stripe.Checkout.Session,
): Promise<void> {
  const uid =
    session.client_reference_id ??
  (typeof session.metadata?.uid === "string" ? session.metadata.uid : null);

  if (!uid) {
    return;
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;

  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id ?? null;

  if (customerId) {
    await writer.mapCustomerToUid(customerId, uid);
  }
  if (subscriptionId) {
    await writer.mapSubscriptionToUid(subscriptionId, uid);
  }

  await writer.writeEntitlement(uid, {
    isPro: true,
    status: "active",
    stripeCustomerId: customerId,
    subscriptionId,
    currentPeriodEnd: null,
    updatedAt: Timestamp.now(),
  });
}

export async function applySubscriptionUpdated(
  writer: EntitlementWriter,
  subscription: Stripe.Subscription,
): Promise<void> {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;

  let uid = await writer.resolveUidFromSubscription(subscription.id);
  if (!uid && customerId) {
    uid = await writer.resolveUidFromCustomer(customerId);
  }
  if (!uid) {
    return;
  }

  await writer.mapSubscriptionToUid(subscription.id, uid);
  if (customerId) {
    await writer.mapCustomerToUid(customerId, uid);
  }

  const status = subscriptionStatus(subscription.status);
  await writer.writeEntitlement(uid, {
    isPro: subscriptionIsPro(subscription.status),
    status,
    stripeCustomerId: customerId,
    subscriptionId: subscription.id,
    currentPeriodEnd: periodEndTimestamp(subscription.current_period_end),
    updatedAt: Timestamp.now(),
  });
}

export async function applySubscriptionDeleted(
  writer: EntitlementWriter,
  subscription: Stripe.Subscription,
): Promise<void> {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;

  let uid = await writer.resolveUidFromSubscription(subscription.id);
  if (!uid && customerId) {
    uid = await writer.resolveUidFromCustomer(customerId);
  }
  if (!uid) {
    return;
  }

  await writer.writeEntitlement(uid, {
    isPro: false,
    status: "canceled",
    stripeCustomerId: customerId,
    subscriptionId: subscription.id,
    currentPeriodEnd: periodEndTimestamp(subscription.current_period_end),
    updatedAt: Timestamp.now(),
  });
}

export async function applyInvoicePaymentFailed(
  writer: EntitlementWriter,
  invoice: Stripe.Invoice,
): Promise<void> {
  const customerId =
    typeof invoice.customer === "string"
      ? invoice.customer
      : invoice.customer?.id;

  if (!customerId) {
    return;
  }

  const uid = await writer.resolveUidFromCustomer(customerId);
  if (!uid) {
    return;
  }

  const subscriptionId =
    typeof invoice.subscription === "string"
      ? invoice.subscription
      : invoice.subscription?.id ?? null;

  await writer.writeEntitlement(uid, {
    isPro: false,
    status: "past_due",
    stripeCustomerId: customerId,
    subscriptionId,
    currentPeriodEnd: null,
    updatedAt: Timestamp.now(),
  });
}

export async function handleStripeEvent(
  writer: EntitlementWriter,
  event: Stripe.Event,
): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
      await applyCheckoutSessionCompleted(
        writer,
        event.data.object as Stripe.Checkout.Session,
      );
      break;
    case "customer.subscription.updated":
      await applySubscriptionUpdated(
        writer,
        event.data.object as Stripe.Subscription,
      );
      break;
    case "customer.subscription.deleted":
      await applySubscriptionDeleted(
        writer,
        event.data.object as Stripe.Subscription,
      );
      break;
    case "invoice.payment_failed":
      await applyInvoicePaymentFailed(
        writer,
        event.data.object as Stripe.Invoice,
      );
      break;
    default:
      break;
  }
}