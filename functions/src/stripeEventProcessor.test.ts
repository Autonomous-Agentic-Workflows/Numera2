import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type Stripe from "stripe";
import {
  DuplicateStripeEventError,
  buildCheckoutCompletedPlan,
  buildEventProcessingPlan,
  buildSubscriptionPlan,
  commitEventPlan,
  processVerifiedStripeWebhookEvent,
} from "./stripeEventProcessor";
import type { EventProcessingPlan } from "./stripeEventProcessor";
import type { WebhookEntitlementConfig } from "./webhookEntitlementConfig";

const PRICE_ID = "price_test_numera_pro";
const config: WebhookEntitlementConfig = {
  configuredPriceId: PRICE_ID,
  allowNoPaymentRequired: false,
};

function checkoutEvent(session: Stripe.Checkout.Session): Stripe.Event {
  return {
    id: "evt_checkout_1",
    object: "event",
    created: 1_000,
    type: "checkout.session.completed",
    data: { object: session },
  } as Stripe.Event;
}

function validCheckoutSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
): Stripe.Checkout.Session {
  return {
    id: "cs_ok",
    object: "checkout.session",
    mode: "subscription",
    payment_status: "paid",
    client_reference_id: "user_1",
    metadata: { uid: "user_1" },
    customer: "cus_1",
    subscription: "sub_1",
    line_items: { data: [{ price: { id: PRICE_ID } }] },
    ...overrides,
  } as Stripe.Checkout.Session;
}

function activeSubscription(
  overrides: Partial<Stripe.Subscription> = {},
): Stripe.Subscription {
  return {
    id: "sub_1",
    object: "subscription",
    status: "active",
    customer: "cus_1",
    current_period_end: 1_800_000_000,
    ...overrides,
  } as Stripe.Subscription;
}

const emptyDb = {
  collection() {
    return {
      doc() {
        return {
          async get() {
            return { exists: false, data: () => undefined };
          },
        };
      },
    };
  },
};

/** In-memory store mirroring transactional webhook commit semantics. */
class MemoryWebhookStore {
  events = new Map<string, { status: string }>();
  entitlements = new Map<string, Record<string, unknown>>();
  failNextCommit = false;
  entitlementWrites = 0;

  async applyEvent(event: Stripe.Event, plan: EventProcessingPlan): Promise<void> {
    if (this.failNextCommit) {
      this.failNextCommit = false;
      throw new Error("transient_failure");
    }

    const eventCompleted = this.events.get(event.id)?.status === "completed";
    const entitlementLastApplied = plan.entitlementPatch
      ? ((this.entitlements.get(plan.entitlementPatch.uid)
          ?.lastAppliedStripeEventCreated as number | undefined) ?? 0)
      : 0;

    const { entitlementApplied } = commitEventPlan(
      { eventAlreadyCompleted: eventCompleted, entitlementLastApplied },
      event,
      plan,
    );

    if (plan.entitlementPatch && entitlementApplied) {
      this.entitlementWrites += 1;
      const patch = plan.entitlementPatch;
      this.entitlements.set(patch.uid, {
        isPro: patch.isPro,
        status: patch.status,
        lastAppliedStripeEventCreated: patch.lastAppliedStripeEventCreated,
        lastAppliedSubscriptionId: patch.lastAppliedSubscriptionId,
      });
    }

    this.events.set(event.id, { status: "completed" });
  }

  async processLikeWebhook(
    event: Stripe.Event,
    plan: EventProcessingPlan,
  ): Promise<{ status: number }> {
    if (this.events.get(event.id)?.status === "completed") {
      return { status: 200 };
    }
    try {
      await this.applyEvent(event, plan);
      return { status: 200 };
    } catch (error: unknown) {
      if (error instanceof DuplicateStripeEventError) {
        return { status: 200 };
      }
      return { status: 503 };
    }
  }
}

describe("buildCheckoutCompletedPlan", () => {
  it("does not grant for invalid checkout sessions", () => {
    const session = validCheckoutSession({
      mode: "payment",
      payment_status: "paid",
    });
    const plan = buildCheckoutCompletedPlan(
      checkoutEvent(session),
      session,
      activeSubscription(),
      config,
    );
    assert.equal(plan.entitlementPatch, null);
  });

  it("does not grant when subscription is past_due", () => {
    const session = validCheckoutSession();
    const plan = buildCheckoutCompletedPlan(
      checkoutEvent(session),
      session,
      activeSubscription({ status: "past_due" }),
      config,
    );
    assert.equal(plan.entitlementPatch, null);
  });
});

describe("checkout.session.completed Stripe re-fetch", () => {
  it("grants when webhook payload lacks line_items but expanded retrieve matches price", async () => {
    const webhookSession = {
      id: "cs_webhook",
      object: "checkout.session",
      mode: "subscription",
      payment_status: "paid",
      client_reference_id: "user_1",
      metadata: { uid: "user_1" },
      customer: "cus_1",
      subscription: "sub_1",
    } as Stripe.Checkout.Session;

    const stripe = {
      checkout: {
        sessions: {
          retrieve: async (id: string) => {
            assert.equal(id, "cs_webhook");
            return validCheckoutSession({ id });
          },
        },
      },
      subscriptions: {
        retrieve: async () => activeSubscription(),
      },
    } as unknown as Stripe;

    const plan = await buildEventProcessingPlan(
      emptyDb as never,
      stripe,
      checkoutEvent(webhookSession),
      config,
    );
    assert.equal(plan.entitlementPatch?.isPro, true);
  });

  it("returns 503 on subscription re-fetch failure with no entitlement write", async () => {
    const store = new MemoryWebhookStore();
    const stripe = {
      checkout: {
        sessions: {
          retrieve: async () => validCheckoutSession(),
        },
      },
      subscriptions: {
        retrieve: async () => {
          throw new Error("stripe unavailable");
        },
      },
    } as unknown as Stripe;

    const event = checkoutEvent({
      id: "cs_fail",
      object: "checkout.session",
      subscription: "sub_1",
    } as Stripe.Checkout.Session);

    const result = await processVerifiedStripeWebhookEvent(
      {
        collection() {
          return {
            doc() {
              return { async get() { return { exists: false }; } };
            },
          };
        },
        async runTransaction() {
          throw new Error("should not write");
        },
      } as never,
      stripe,
      event,
      config,
    );

    assert.equal(result.status, 503);
    assert.equal(store.entitlementWrites, 0);
  });
});

describe("memory webhook idempotency", () => {
  it("transient failure then retry grants Pro once", async () => {
    const store = new MemoryWebhookStore();
    const event = checkoutEvent(validCheckoutSession());
    const plan = buildCheckoutCompletedPlan(
      event,
      validCheckoutSession(),
      activeSubscription(),
      config,
    );

    store.failNextCommit = true;
    const failed = await store.processLikeWebhook(event, plan);
    assert.equal(failed.status, 503);
    assert.equal(store.entitlementWrites, 0);
    assert.equal(store.events.has(event.id), false);

    const ok = await store.processLikeWebhook(event, plan);
    assert.equal(ok.status, 200);
    assert.equal(store.entitlementWrites, 1);
    assert.equal(store.entitlements.get("user_1")?.isPro, true);
  });

  it("duplicate delivery returns 200 without double-apply", async () => {
    const store = new MemoryWebhookStore();
    const event = checkoutEvent(validCheckoutSession());
    const plan = buildCheckoutCompletedPlan(
      event,
      validCheckoutSession(),
      activeSubscription(),
      config,
    );

    assert.equal((await store.processLikeWebhook(event, plan)).status, 200);
    assert.equal((await store.processLikeWebhook(event, plan)).status, 200);
    assert.equal(store.entitlementWrites, 1);
  });
});

describe("out-of-order subscription events", () => {
  it("ignores stale active update after newer delete via event.created", async () => {
    const store = new MemoryWebhookStore();
    store.entitlements.set("user_1", {
      isPro: false,
      status: "canceled",
      lastAppliedStripeEventCreated: 500,
    });

    const staleActiveEvent = {
      id: "evt_stale_active",
      object: "event",
      created: 100,
      type: "customer.subscription.updated",
    } as Stripe.Event;

    const plan = buildSubscriptionPlan(
      staleActiveEvent,
      activeSubscription({ status: "active" }),
      "user_1",
      config,
    );

    await store.applyEvent(staleActiveEvent, plan);
    assert.equal(store.entitlements.get("user_1")?.isPro, false);
    assert.equal(store.entitlementWrites, 0);
  });
});

describe("processVerifiedStripeWebhookEvent prefetch failures", () => {
  it("returns 503 when plan build fails", async () => {
    const failingDb = {
      collection() {
        return {
          doc() {
            return {
              async get() {
                throw new Error("firestore down");
              },
            };
          },
        };
      },
    };

    const stripe = {
      subscriptions: {
        retrieve: async () => ({
          id: "sub_x",
          customer: "cus_x",
          status: "active",
        }),
      },
    } as unknown as Stripe;

    const result = await processVerifiedStripeWebhookEvent(
      failingDb as never,
      stripe,
      {
        id: "evt_sub",
        created: 1,
        type: "customer.subscription.updated",
        data: {
          object: {
            id: "sub_x",
            object: "subscription",
            customer: "cus_x",
            status: "active",
          },
        },
      } as Stripe.Event,
      config,
    );
    assert.equal(result.status, 503);
  });
});