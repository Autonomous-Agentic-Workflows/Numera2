import { onRequest, onCall, HttpsError } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { GoogleGenAI } from "@google/genai";
import Stripe from "stripe";
import * as admin from "firebase-admin";
import { createOriginCors, withCors } from "./corsUtil";
import { buildCheckoutRedirectUrls, validateReturnUrl } from "./returnUrl";
import {
  apiKeySecret,
  resolveAllowedOrigins,
  returnUrlValidationOptions,
  stripeSecretKey,
  stripeWebhookSecret,
} from "./config";
import {
  loadWebhookEntitlementConfig,
  stripePriceIdParam,
} from "./webhookEntitlementConfig";
import {
  defaultAuthGuardDeps,
  requireAuthAndAppCheck,
} from "./authGuard";
import { ENTITLEMENTS_COLLECTION } from "./entitlements";
import { handleStripeWebhookHttp } from "./stripeWebhook";

if (admin.apps.length === 0) {
  admin.initializeApp();
}

const allowedOrigins = resolveAllowedOrigins(process.env.NODE_ENV);
const corsHandler = createOriginCors(allowedOrigins);
const returnUrlOpts = returnUrlValidationOptions(allowedOrigins);

const authDeps = defaultAuthGuardDeps();
const db = admin.firestore();

export const generateFinancialInsight = onRequest(
  {
    secrets: [apiKeySecret],
  },
  (request, response) => {
    withCors(corsHandler, request, response, async () => {
      if (request.method !== "POST") {
        response.status(405).send("Method Not Allowed");
        return;
      }

      const auth = await requireAuthAndAppCheck(request, authDeps);
      if (!auth.ok) {
        response.status(auth.status).json({ error: auth.error });
        return;
      }

      const apiKey = apiKeySecret.value();
      if (!apiKey) {
        logger.error("API_KEY secret is not set");
        response.status(500).json({ error: "Server misconfiguration" });
        return;
      }

      try {
        const { calculations, bankBreakdown } = request.body;

        if (!calculations) {
          response.status(400).json({ error: "Missing calculation data" });
          return;
        }

        const ai = new GoogleGenAI({ apiKey });

        const prompt = `
          As a senior financial analyst, provide a brief, actionable executive summary (max 100 words) for a business with the following current snapshot:
          
          - Total Liquid Cash (Bank): $${calculations.totalBank}
          - Total Credit Debt: $${calculations.totalCredit}
          - Net Cash Position: $${calculations.netBank}
          
          - Accounts Receivable (AR): $${calculations.totalAR}
          - Accounts Payable (AP): $${calculations.totalAP}
          - Net Operational Float: $${calculations.netReceivables}
          
          - Business Net Exact (BNE): $${calculations.bne}
          
          Additional Context on Bank Breakdown:
          ${bankBreakdown}
          
          Focus on liquidity and solvency. Provide one key recommendation. Use a professional but direct tone.
        `;

        const result = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: prompt,
        });

        response.json({ insight: result.text });
      } catch (error: unknown) {
        logger.error("Gemini Error", error);
        response.status(500).json({ error: "Failed to generate insight" });
      }
    });
  },
);

export const createStripeCheckoutSession = onRequest(
  {
    secrets: [stripeSecretKey],
  },
  (request, response) => {
    withCors(corsHandler, request, response, async () => {
      if (request.method !== "POST") {
        response.status(405).send("Method Not Allowed");
        return;
      }

      const auth = await requireAuthAndAppCheck(request, authDeps);
      if (!auth.ok) {
        response.status(auth.status).json({ error: auth.error });
        return;
      }

      const stripeKey = stripeSecretKey.value();
      if (!stripeKey) {
        logger.error("STRIPE_SECRET_KEY is not set");
        response.status(500).json({ error: "Server payment misconfiguration" });
        return;
      }

      try {
        const stripe = new Stripe(stripeKey, { apiVersion: "2023-10-16" });
        const { returnUrl } = request.body as { returnUrl?: unknown };

        if (!returnUrl || typeof returnUrl !== "string") {
          response.status(400).json({ error: "Missing or invalid returnUrl" });
          return;
        }

        const validated = validateReturnUrl(returnUrl, returnUrlOpts);
        if (!validated.ok) {
          logger.warn("Invalid returnUrl attempted");
          response.status(400).json({ error: "Invalid returnUrl" });
          return;
        }

        const { successUrl, cancelUrl } = buildCheckoutRedirectUrls(validated.url);
        const configuredPriceId = stripePriceIdParam.value().trim();

        const lineItems = configuredPriceId
          ? [{ price: configuredPriceId, quantity: 1 }]
          : [
              {
                price_data: {
                  currency: "usd",
                  product_data: {
                    name: "Numera Pro Annual",
                    description: "Unlimited PDF Exports & Cloud Sync",
                  },
                  unit_amount: 1000,
                  recurring: { interval: "year" as const },
                },
                quantity: 1,
              },
            ];

        const session = await stripe.checkout.sessions.create({
          payment_method_types: ["card"],
          line_items: lineItems,
          mode: "subscription",
          client_reference_id: auth.uid,
          metadata: { uid: auth.uid },
          success_url: successUrl,
          cancel_url: cancelUrl,
        });

        response.json({ url: session.url });
      } catch (error: unknown) {
        logger.error("Stripe Error", error);
        response.status(500).json({ error: "Failed to create checkout session" });
      }
    });
  },
);

export const stripeWebhook = onRequest(
  {
    secrets: [stripeSecretKey, stripeWebhookSecret],
    cors: false,
  },
  async (request, response) => {
    const stripeKey = stripeSecretKey.value();
    if (!stripeKey) {
      response.status(503).send("Service unavailable");
      return;
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2023-10-16" });
    await handleStripeWebhookHttp(request, response, {
      stripe,
      webhookSecret: stripeWebhookSecret.value(),
      db,
      config: loadWebhookEntitlementConfig(),
    });
  },
);

export const getEntitlement = onCall(
  {
    enforceAppCheck: true,
  },
  async (request) => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in required");
    }

    const snap = await db
      .collection(ENTITLEMENTS_COLLECTION)
      .doc(request.auth.uid)
      .get();

    if (!snap.exists) {
      return {
        isPro: false,
        status: "inactive",
        stripeCustomerId: null,
        subscriptionId: null,
        currentPeriodEnd: null,
      };
    }

    const data = snap.data()!;
    return {
      isPro: Boolean(data.isPro),
      status: (data.status as string) ?? "inactive",
      stripeCustomerId: (data.stripeCustomerId as string | null) ?? null,
      subscriptionId: (data.subscriptionId as string | null) ?? null,
      currentPeriodEnd: data.currentPeriodEnd ?? null,
    };
  },
);