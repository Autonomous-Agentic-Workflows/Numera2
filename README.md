# Numera2

Numera is a "precision financial clarity" web/mobile app for freelancers and small contractors. It tracks accounts receivable, accounts payable and bank balances with exact decimal math, and includes tools such as a pricing sheet, hourly rate calculator, cash-flow forecast, budget planner, recurring transactions and a to-do list. A freemium model gates some features (for example 60/90-day forecasts).

The repo evolved out of an AI Studio app ("Numera Test Environment" in `metadata.json`). Its former placeholder README only described the AI Studio template.

## Known issues: setup currently broken on main

On a clean checkout of `main`, `npm install`, `npm run build` and `npm run dev` all fail because of four problems:

1. **Peer dependency conflict:** `@capacitor-community/sqlite` `^7.0.2` requires Capacitor 7, but `package.json` pins `@capacitor/core` and `@capacitor/cli` to `6.0.0`.
2. **Corrupt lockfile:** `package-lock.json` contains unresolved git merge conflict markers (121 `<<<<<<<` / `=======` / `>>>>>>>` blocks), so npm cannot parse it.
3. **Missing package:** `postcss.config.js` references `@tailwindcss/postcss`, which is not listed in `package.json`.
4. **Conflict markers in source:** `src/main.tsx` contains unresolved git merge conflict markers, so the TypeScript/Vite build fails.

**Install workaround:**

```bash
npm install --legacy-peer-deps
```

This gets past the Capacitor peer conflict only. **Build and dev still fail** until the conflict markers in `package-lock.json` and `src/main.tsx` are resolved (and `@tailwindcss/postcss` is added or the PostCSS config is fixed) in the code. This README does not change any code.

## Tech stack

- TypeScript, React 19, Vite 6
- `decimal.js` for money math, `recharts` for charts
- Capacitor 6 (`@capacitor/core`, haptics, keyboard, status-bar) with `@capacitor-community/sqlite` for on-device storage
- `@google/genai` for AI features (`services/geminiService.ts`)
- Stripe public-key based payment UI (`services/paymentService.ts`, `components/StripePaymentModal.tsx`)
- Firebase Hosting config (`firebase.json`) and a `functions/` Firebase Functions project

## Prerequisites

- Node.js and npm (version not pinned in the repo, unverified)
- Optional: Firebase CLI for hosting and deploy
- Optional: Capacitor tooling plus Android Studio or Xcode for native builds (`capacitor.config.ts` is present; native project folders were not seen at the top level)

## Install

```bash
npm install --legacy-peer-deps
```

Plain `npm install` fails on `main`. See [Known issues](#known-issues-setup-currently-broken-on-main).

## Configuration

Copy `.env.local.example` to `.env.local` (names only; never commit values):

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_RECAPTCHA_SITE_KEY`: read in `src/config/firebase.ts` but not listed in `.env.local.example`

Note: no source file imports `src/config/firebase.ts` today (only docs reference it, per GitHub code search), so these Firebase variables have no effect until that module is wired in.

`.env.local.example` also lists `VITE_GEMINI_API_KEY` and `VITE_STRIPE_PUBLIC_KEY`, but neither is read anywhere in the code. Gemini is called through a Firebase Functions endpoint (`/api/generateFinancialInsight`) and payments use a Stripe Payment Link. The Vite config reads a `GEMINI_API_KEY` (no `VITE_` prefix) from env files and exposes it as `process.env.GEMINI_API_KEY`.

Variables prefixed `VITE_` are embedded in the client bundle, so only public or restricted keys belong there.

## Run

```bash
npm run dev       # vite dev server
npm run build     # vite build -> dist/
npm run preview   # preview the production build
```

Scripts come from `package.json`. No test or lint scripts exist.

## Deploy

`firebase.json` serves `dist/` from Firebase Hosting with an SPA rewrite to `index.html`. The existing status report says deploy is `firebase login --reauth` then `firebase deploy --only hosting` (taken from `COMPLETE_STATUS_REPORT.md`, unverified).

## Project layout

```
App.tsx, index.tsx, index.html, types.ts, config.ts
components/    BankInput, FinancialInput, BudgetPlanner, BusinessTools, CashFlowForecast,
               HourlyRateCalculator, PricingCalculator, PricingSheet, RecurringTransactions,
               StripePaymentModal, TodoList, ToolsMenu, ErrorBoundary
services/      databaseService, geminiService, hapticService, paymentService,
               recurringService, todoService
functions/     Firebase Functions project (src/, lib/)
src/           Additional sources
docs/          Extra documentation
firebase.json, capacitor.config.ts, vite.config.ts, tsconfig.json, tailwind.config.js
*-Homebook.*   Alternate "Homebook" config variants (package, tsconfig, vite, index)
*.md           Session / status / roadmap notes (COMPLETE_STATUS_REPORT, TOOLS_DOCUMENTATION, ...)
Numera2/       Nested folder (purpose unverified)
```

## Status

Active prototype with feature-complete "Tools" menu per `COMPLETE_STATUS_REPORT.md` (December 2025). Hosting needs a re-authenticated Firebase deploy. The repo root has many session notes and duplicate "Homebook" variants that could be cleaned up.
