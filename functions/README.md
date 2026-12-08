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

## Tests

```bash
npm test
```

From the repo root: `npm run test:functions`