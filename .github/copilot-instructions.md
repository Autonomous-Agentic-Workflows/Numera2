# Copilot Instructions for Numera2

## Project Overview
Numera2 is a modular TypeScript/React app for financial planning and business tools. It emphasizes clear separation of UI (in `src/components/`) and business logic (in `src/services/`), with extensibility and maintainability as core goals.

## Architecture & Patterns
- **UI Components:**
  - React UI lives under `src/components/`, organized by feature (`financial/`, `tools/`, `layout/`).
  - Contractor tools are launched from `src/components/ToolsModal.tsx`.
  - Components stay presentational where possible; app-level state lives in `src/App.tsx`.
- **Service Layer:**
  - Business logic and integrations are in `src/services/`.
  - Services are imported into components as needed, not globally.
- **Data Flow:**
  - Data flows from parent to child via props. Services handle async work and return results to components.
  - No global state management library; use React state/hooks and service calls.
- **Type Safety:**
  - Shared types are in `src/types/`. Import shared types from there.
- **Configuration:**
  - App-wide config: `src/config/constants.ts`, `capacitor.config.ts`.
  - API keys/secrets: `.env.local` (not committed).

## Developer Workflows
- **Install & Run:**
  - `npm install`
  - `npm run dev` (Vite on port 3000)
  - Set `GEMINI_API_KEY` in `.env.local` when using AI features
- **Build:**
  - `npm run build`

## Integration & Conventions
- **Money math:** use `decimal.js` for calculations; store cents in SQLite where applicable.
- **Platform checks:** guard native APIs with `Capacitor.getPlatform() === 'web'` before calling Capacitor plugins.
- **Payments:** `src/services/paymentService.ts` opens the Stripe payment link on web.

## References
- [README.md](../README.md)
- [docs/PROJECT_STRUCTURE.md](../docs/PROJECT_STRUCTURE.md)