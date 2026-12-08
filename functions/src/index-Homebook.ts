import { onRequest } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { GoogleGenAI } from "@google/genai";
import Stripe from "stripe";
import { createOriginCors, withCors } from "./corsUtil";
import { buildCheckoutRedirectUrls, validateReturnUrl } from "./returnUrl";

const isProduction = process.env.NODE_ENV === "production";

const httpsOrigins: string[] = [
  // TODO: Add production frontend origin(s) before deploy.
  // "https://your-production-domain.com",
];

const allowedOrigins: string[] = isProduction
  ? [...httpsOrigins]
  : ["http://localhost:3000", ...httpsOrigins];

const corsHandler = createOriginCors(allowedOrigins);

const returnUrlOptions = {
  allowedOrigins,
  allowHttpLocalhostDev: !isProduction,
} as const;

// --- GEN AI FUNCTION ---
// The secret "API_KEY" must be set in Firebase via `firebase functions:secrets:set API_KEY`
export const generateFinancialInsight = onRequest(
  { secrets: ["API_KEY"] },
  (request, response) => {
    withCors(corsHandler, request, response, async () => {
      if (request.method !== "POST") {
        response.status(405).send("Method Not Allowed");
        return;
      }

      const apiKey = process.env.API_KEY;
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

        const ai = new GoogleGenAI({ apiKey: apiKey });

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
        const message =
          error instanceof Error ? error.message : "Failed to generate insight";
        response.status(500).json({ error: message });
      }
    });
  },
);

// --- STRIPE PAYMENT FUNCTION ---
// The secret "STRIPE_SECRET_KEY" must be set via `firebase functions:secrets:set STRIPE_SECRET_KEY`
export const createStripeCheckoutSession = onRequest(
  { secrets: ["STRIPE_SECRET_KEY"] },
  (request, response) => {
    withCors(corsHandler, request, response, async () => {
      if (request.method !== "POST") {
        response.status(405).send("Method Not Allowed");
        return;
      }

      const stripeKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeKey) {
        logger.error("STRIPE_SECRET_KEY is not set");
        response.status(500).json({ error: "Server payment misconfiguration" });
        return;
      }

      try {
        const stripe = new Stripe(stripeKey, { apiVersion: "2023-10-16" });
        const { returnUrl } = request.body;

        if (!returnUrl || typeof returnUrl !== "string") {
          response.status(400).json({ error: "Missing or invalid returnUrl" });
          return;
        }

        const validated = validateReturnUrl(returnUrl, returnUrlOptions);
        if (!validated.ok) {
          logger.warn(`Invalid returnUrl attempted: ${returnUrl}`);
          response.status(400).json({ error: "Invalid returnUrl" });
          return;
        }

        const { successUrl, cancelUrl } = buildCheckoutRedirectUrls(validated.url);

        const session = await stripe.checkout.sessions.create({
          payment_method_types: ["card"],
          line_items: [
            {
              price_data: {
                currency: "usd",
                product_data: {
                  name: "Numera Pro Annual",
                  description: "Unlimited PDF Exports & Cloud Sync",
                },
                unit_amount: 1000,
              },
              quantity: 1,
            },
          ],
          mode: "payment",
          success_url: successUrl,
          cancel_url: cancelUrl,
        });

        response.json({ url: session.url });
      } catch (error: unknown) {
        logger.error("Stripe Error", error);
        const message =
          error instanceof Error ? error.message : "Failed to create checkout session";
        response.status(500).json({ error: message });
      }
    });
  },
);