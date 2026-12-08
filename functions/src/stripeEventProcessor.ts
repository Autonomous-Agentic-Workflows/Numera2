import type { Firestore } from "firebase-admin/firestore";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type Stripe from "stripe";
import { evaluateCheckoutSessionForProGrant } from "./checkoutValidation";
import type { WebhookEntitlementConfig } from "./webhookEntitlementConfig";
import {
  ENTITLEMENTS_COLLECTION,
  STRIPE_CUSTOMER_UID_COLLECTION,
  STRIPE_EVENTS_COLLECTION,
  STRIPE_SUBSCRIPTION_UID_COLLECTION,
  type EntitlementStatus,
} from "./entitlements";

export class DuplicateStripeEventError extends Error {
  constructor() {
    super("duplicate_stripe_event");
    this.name = "DuplicateStripeEventError";
  }
}

export class StripeRefetchError extends Error {
  constructor() {
    super("stripe_refetch_failed");
    this.name = "StripeRefetchError";
  }
}

export interface EntitlementPatch {
  uid: string;
  isPro: boolean;
  status: EntitlementStatus;
  stripeCustomerId: string | null;
  subscriptionId: string | null;
  currentPeriodEnd: Timestamp | null;
  lastAppliedStripeEventCreated: number;
  lastAppliedSubscriptionId: string | null;
}

export interface EventProcessingPlan {
  entitlementPatch: EntitlementPatch | null;
  customerMaps: Array<{ customerId: string; uid: string }>;
  subscriptionMaps: Array<{ subscriptionId: string; uid: string }>;
}

function periodEndTimestamp(
  unixSeconds: number | null | undefined,
): Timestamp | null {
  if (unixSeconds == null) {
    return null;
  }
  return Timestamp.fromMillis(unixSeconds * 1000);
}

function subscriptionIsPro(
  status: Stripe.Subscription.Status,
  config: WebhookEntitlementConfig,
): boolean {
  if (status === "active") {
    return true;
  }
  if (status === "trialing" && config.allowNoPaymentRequired) {
    return true;
  }
  return false;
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

export async function retrieveAuthoritativeSubscription(
  stripe: Stripe,
  subscriptionId: string,
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.retrieve(subscriptionId);
}

export async function retrieveCheckoutSessionForWebhook(
  stripe: Stripe,
  sessionId: string,
): Promise<Stripe.Checkout.Session> {
  return stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items.data.price"],
  });
}

export function buildCheckoutCompletedPlan(
  event: Stripe.Event,
  session: Stripe.Checkout.Session,
  subscription: Stripe.Subscription,
  config: WebhookEntitlementConfig,
): EventProcessingPlan {
  const decision = evaluateCheckoutSessionForProGrant(session, config);
  const empty: EventProcessingPlan = {
    entitlementPatch: null,
    customerMaps: [],
    subscriptionMaps: [],
  };
  if (!decision.grant) {
    return empty;
  }

  const isPro = subscriptionIsPro(subscription.status, config);
  if (!isPro) {
    return empty;
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;

  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id ?? subscription.id;

  const status = subscriptionStatus(subscription.status);

  const maps: EventProcessingPlan = {
    entitlementPatch: null,
    customerMaps: customerId
      ? [{ customerId, uid: decision.uid }]
      : [],
    subscriptionMaps: subscriptionId
      ? [{ subscriptionId, uid: decision.uid }]
      : [],
  };

  maps.entitlementPatch = {
    uid: decision.uid,
    isPro: true,
    status,
    stripeCustomerId: customerId,
    subscriptionId,
    currentPeriodEnd: periodEndTimestamp(subscription.current_period_end),
    lastAppliedStripeEventCreated: event.created,
    lastAppliedSubscriptionId: subscriptionId,
  };

  return maps;
}

export function buildSubscriptionPlan(
  event: Stripe.Event,
  subscription: Stripe.Subscription,
  uid: string,
  config: WebhookEntitlementConfig,
): EventProcessingPlan {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;

  const status = subscriptionStatus(subscription.status);
  return {
    entitlementPatch: {
      uid,
      isPro: subscriptionIsPro(subscription.status, config),
      status,
      stripeCustomerId: customerId,
      subscriptionId: subscription.id,
      currentPeriodEnd: periodEndTimestamp(subscription.current_period_end),
      lastAppliedStripeEventCreated: event.created,
      lastAppliedSubscriptionId: subscription.id,
    },
    customerMaps: [{ customerId, uid }],
    subscriptionMaps: [{ subscriptionId: subscription.id, uid }],
  };
}

export function buildInvoicePaymentFailedPlan(
  event: Stripe.Event,
  invoice: Stripe.Invoice,
  uid: string,
): EventProcessingPlan {
  const customerId =
    typeof invoice.customer === "string"
      ? invoice.customer
      : invoice.customer?.id ?? null;

  const subscriptionId =
    typeof invoice.subscription === "string"
      ? invoice.subscription
      : invoice.subscription?.id ?? null;

  return {
    entitlementPatch: {
      uid,
      isPro: false,
      status: "past_due",
      stripeCustomerId: customerId,
      subscriptionId,
      currentPeriodEnd: null,
      lastAppliedStripeEventCreated: event.created,
      lastAppliedSubscriptionId: subscriptionId,
    },
    customerMaps: customerId ? [{ customerId, uid }] : [],
    subscriptionMaps: subscriptionId
      ? [{ subscriptionId, uid }]
      : [],
  };
}

async function resolveUidForSubscription(
  db: Firestore,
  subscriptionId: string,
  customerId: string,
): Promise<string | null> {
  const subSnap = await db
    .collection(STRIPE_SUBSCRIPTION_UID_COLLECTION)
    .doc(subscriptionId)
    .get();
  if (subSnap.exists) {
    return (subSnap.data()?.uid as string | undefined) ?? null;
  }
  const custSnap = await db
    .collection(STRIPE_CUSTOMER_UID_COLLECTION)
    .doc(customerId)
    .get();
  return (custSnap.data()?.uid as string | undefined) ?? null;
}

export async function buildEventProcessingPlan(
  db: Firestore,
  stripe: Stripe,
  event: Stripe.Event,
  config: WebhookEntitlementConfig,
): Promise<EventProcessingPlan> {
  switch (event.type) {
    case "checkout.session.completed": {
      const eventSession = event.data.object as Stripe.Checkout.Session;
      let session: Stripe.Checkout.Session;
      try {
        session = await retrieveCheckoutSessionForWebhook(
          stripe,
          eventSession.id,
        );
      } catch {
        throw new StripeRefetchError();
      }

      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription?.id;

      if (!subscriptionId) {
        return {
          entitlementPatch: null,
          customerMaps: [],
          subscriptionMaps: [],
        };
      }

      let subscription: Stripe.Subscription;
      try {
        subscription = await retrieveAuthoritativeSubscription(
          stripe,
          subscriptionId,
        );
      } catch {
        throw new StripeRefetchError();
      }

      return buildCheckoutCompletedPlan(event, session, subscription, config);
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const eventSub = event.data.object as Stripe.Subscription;
      let subscription: Stripe.Subscription;
      try {
        subscription = await retrieveAuthoritativeSubscription(
          stripe,
          eventSub.id,
        );
      } catch {
        throw new StripeRefetchError();
      }
      const customerId =
        typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer.id;
      const uid = await resolveUidForSubscription(
        db,
        subscription.id,
        customerId,
      );
      if (!uid) {
        return {
          entitlementPatch: null,
          customerMaps: [],
          subscriptionMaps: [],
        };
      }
      return buildSubscriptionPlan(event, subscription, uid, config);
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId =
        typeof invoice.customer === "string"
          ? invoice.customer
          : invoice.customer?.id;
      if (!customerId) {
        return {
          entitlementPatch: null,
          customerMaps: [],
          subscriptionMaps: [],
        };
      }
      const custSnap = await db
        .collection(STRIPE_CUSTOMER_UID_COLLECTION)
        .doc(customerId)
        .get();
      const uid = (custSnap.data()?.uid as string | undefined) ?? null;
      if (!uid) {
        return {
          entitlementPatch: null,
          customerMaps: [],
          subscriptionMaps: [],
        };
      }
      return buildInvoicePaymentFailedPlan(event, invoice, uid);
    }
    default:
      return {
        entitlementPatch: null,
        customerMaps: [],
        subscriptionMaps: [],
      };
  }
}

export interface EventCommitContext {
  eventAlreadyCompleted: boolean;
  entitlementLastApplied: number;
}

export interface EventCommitResult {
  entitlementApplied: boolean;
}

/**
 * Atomic idempotency + entitlement commit. Used by Firestore transactions and in-memory tests.
 */
export function commitEventPlan(
  context: EventCommitContext,
  event: Stripe.Event,
  plan: EventProcessingPlan,
): EventCommitResult {
  if (context.eventAlreadyCompleted) {
    throw new DuplicateStripeEventError();
  }

  let entitlementApplied = false;
  if (
    plan.entitlementPatch &&
    event.created >= context.entitlementLastApplied
  ) {
    entitlementApplied = true;
  }

  return { entitlementApplied };
}

export async function applyEventPlanInTransaction(
  db: Firestore,
  event: Stripe.Event,
  plan: EventProcessingPlan,
): Promise<void> {
  const eventRef = db.collection(STRIPE_EVENTS_COLLECTION).doc(event.id);

  await db.runTransaction(async (tx) => {
    const eventSnap = await tx.get(eventRef);
    const entitlementLastApplied = plan.entitlementPatch
      ? (
          await tx.get(
            db.collection(ENTITLEMENTS_COLLECTION).doc(plan.entitlementPatch.uid),
          )
        ).data()?.lastAppliedStripeEventCreated ?? 0
      : 0;

    const { entitlementApplied } = commitEventPlan(
      {
        eventAlreadyCompleted:
          eventSnap.exists && eventSnap.data()?.status === "completed",
        entitlementLastApplied: entitlementLastApplied as number,
      },
      event,
      plan,
    );

    for (const map of plan.customerMaps) {
      tx.set(db.collection(STRIPE_CUSTOMER_UID_COLLECTION).doc(map.customerId), {
        uid: map.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    for (const map of plan.subscriptionMaps) {
      tx.set(
        db.collection(STRIPE_SUBSCRIPTION_UID_COLLECTION).doc(map.subscriptionId),
        {
          uid: map.uid,
          updatedAt: FieldValue.serverTimestamp(),
        },
      );
    }

    if (plan.entitlementPatch && entitlementApplied) {
      const patch = plan.entitlementPatch;
      const entRef = db.collection(ENTITLEMENTS_COLLECTION).doc(patch.uid);
      tx.set(
        entRef,
        {
          isPro: patch.isPro,
          status: patch.status,
          stripeCustomerId: patch.stripeCustomerId,
          subscriptionId: patch.subscriptionId,
          currentPeriodEnd: patch.currentPeriodEnd,
          lastAppliedStripeEventCreated: patch.lastAppliedStripeEventCreated,
          lastAppliedSubscriptionId: patch.lastAppliedSubscriptionId,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    tx.set(eventRef, {
      status: "completed",
      processedAt: FieldValue.serverTimestamp(),
      stripeEventType: event.type,
    });
  });
}

export async function isStripeEventAlreadyCompleted(
  db: Firestore,
  eventId: string,
): Promise<boolean> {
  const snap = await db.collection(STRIPE_EVENTS_COLLECTION).doc(eventId).get();
  return snap.exists && snap.data()?.status === "completed";
}

export async function processVerifiedStripeWebhookEvent(
  db: Firestore,
  stripe: Stripe,
  event: Stripe.Event,
  config: WebhookEntitlementConfig,
): Promise<{ status: number; body: string }> {
  try {
    if (await isStripeEventAlreadyCompleted(db, event.id)) {
      return { status: 200, body: "OK" };
    }
  } catch {
    return { status: 503, body: "Service unavailable" };
  }

  let plan: EventProcessingPlan;
  try {
    plan = await buildEventProcessingPlan(db, stripe, event, config);
  } catch (error: unknown) {
    if (error instanceof StripeRefetchError) {
      return { status: 503, body: "Service unavailable" };
    }
    return { status: 503, body: "Service unavailable" };
  }

  try {
    await applyEventPlanInTransaction(db, event, plan);
    return { status: 200, body: "OK" };
  } catch (error: unknown) {
    if (error instanceof DuplicateStripeEventError) {
      return { status: 200, body: "OK" };
    }
    return { status: 503, body: "Service unavailable" };
  }
}