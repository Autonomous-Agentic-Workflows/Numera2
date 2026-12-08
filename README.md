# Numera2

Numera is a "precision financial clarity" web/mobile app for freelancers and small contractors. It tracks accounts receivable, accounts payable and bank balances with exact decimal math, and includes tools such as a pricing sheet, hourly rate calculator, cash-flow forecast, budget planner, recurring transactions and a to-do list. A freemium model gates some features (for example 60/90-day forecasts).

The repo evolved out of an AI Studio app ("Numera Test Environment" in `metadata.json`). Its former placeholder README only described the AI Studio template.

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
npm install
```

## Configuration

Copy `.env.local.example` to `.env.local` (names only; never commit values):

- `VITE_GEMINI_API_KEY`
- `VITE_STRIPE_PUBLIC_KEY`
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_PROJECT_ID`

Variables prefixed `VITE_` are embedded in the client bundle, so only public or restricted keys belong there.

## Run

```bash
npm run dev       # vite dev server
npm run build     # vite build -> dist/
npm run preview   # preview the production build
```

Scripts come from `package.json`; not executed while writing this README (unverified). No test or lint scripts exist.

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
