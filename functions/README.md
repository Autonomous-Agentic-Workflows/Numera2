# Numera Firebase Functions

Server-verified Stripe Pro entitlements, checkout session creation, Gemini insights, and the Stripe webhook.

## Secrets (names only)

Set these with Firebase Functions secrets — **never** commit values:

- `STRIPE_SECRET_KEY` — Stripe secret API key
- `STRIPE_WEBHOOK_SECRET` — Stripe webhook signing secret (`whsec_…`)
- `API_KEY` — Google AI / Gemini key for `generateFinancialInsight`

```bash
firebase functions:secrets:set STRIPE_SECRET_KEY
firebase functions:secrets:set STRIPE_WEBHOOK_SECRET
firebase functions:secrets:set API_KEY
```

## Parameters

- `APP_ORIGIN` — Production web origin for CORS and checkout `returnUrl` validation (e.g. `https://YOUR_PROJECT.web.app`). Defaults to empty until set.
- `STRIPE_PRICE_ID` — **Required** for checkout. Stripe Price ID for the Pro subscription (not a secret; webhook retrieves the session with expanded `line_items` to verify this price).
- `STRIPE_ALLOW_NO_PAYMENT_REQUIRED` — Defaults to **`false`**. Leave it off unless a trial flow is explicitly approved; when off, `no_payment_required` checkout sessions are rejected and do not grant Pro.

```bash
firebase functions:config:set APP_ORIGIN="https://YOUR_PROJECT.web.app"
# or use Firebase params / .env for emulators per your project setup
```

Documented default when unset: configure `APP_ORIGIN` before the first production deploy.

## Local webhook testing

Use the Stripe CLI to forward events (test mode keys only):

```bash
stripe listen --forward-to http://127.0.0.1:5001/YOUR_PROJECT/us-central1/stripeWebhook
```

Use the signing secret printed by `stripe listen` as `STRIPE_WEBHOOK_SECRET` in the emulator environment.

Unit tests use `stripe.webhooks.generateTestHeaderString` with a fake `whsec_test…` fixture — no live keys.

## Deploy (requires approval)

Deploying functions, setting production secrets, or changing Stripe dashboard settings requires explicit approval from the project owner.

```bash
npm run build
firebase deploy --only functions,firestore:rules
```

Do **not** deploy from CI until security review and owner approval are complete.

## Webhook ordering and idempotency

- **Idempotency:** Each webhook marks `stripe_events/{eventId}` completed in the **same Firestore transaction** as entitlement updates. True duplicates return HTTP 200; transient failures return 5xx so Stripe retries.
- **Checkout grants:** `checkout.session.completed` grants Pro only for `mode: subscription`, allowed payment status (`paid`, or `no_payment_required` when `STRIPE_ALLOW_NO_PAYMENT_REQUIRED=true`), matching `STRIPE_PRICE_ID`, and matching `client_reference_id` / `metadata.uid`.
- **Out-of-order events:** Subscription lifecycle handlers **re-fetch the subscription from Stripe** before applying state. Entitlements also store `lastAppliedStripeEventCreated`; older `event.created` values do not regress newer entitlement state.

## Tests

```bash
npm test
```

From the repo root: `npm run test:functions`