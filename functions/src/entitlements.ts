import { Timestamp } from "firebase-admin/firestore";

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
  lastAppliedStripeEventCreated?: number;
  lastAppliedSubscriptionId?: string | null;
  updatedAt: Timestamp;
}