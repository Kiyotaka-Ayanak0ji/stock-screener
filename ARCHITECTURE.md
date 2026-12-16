# Architecture

EquityIQ uses a React/Vite frontend, a compatible authentication and data API, PostgreSQL, and Deno functions. Node.js builds and serves the frontend during development; there is no separate Node.js application API in the repository.

## Responsibilities

| Layer | Location | Responsibility |
| --- | --- | --- |
| Browser | `src/` | Pages, account preferences, watchlists, quote display, filters, and holdings |
| Static delivery | `Dockerfile`, `docker/nginx.conf`, `vercel.json` | Built frontend and application route fallback |
| Authentication | Backend Auth service | Accounts, sessions, confirmation, and Google OAuth |
| Data API | Backend PostgREST service | Application table access governed by database policies |
| Database | `supabase/migrations/`, `db/migrations/` | Records, access policies, functions, and email queues |
| Functions | `supabase/functions/` | Quote proxies, payments, email, sharing, and admin operations |

The managed installation uses Lovable Cloud. A standalone installation needs equivalent services and explicit runtime configuration; MIGRATION.md describes the move. NVIDIA requests go directly to NVIDIA when `NVIDIA_NIM_API_KEY` is set and through the Lovable connector otherwise (`supabase/functions/_shared/nvidia.ts`).

## Request flow

```text
Browser -> static frontend
Browser -> backend Auth -> database
Browser -> backend data API -> database access policies
Browser -> Deno functions -> database and external providers
Scheduler -> email functions -> queues and mail transport
```

The browser needs a reachable backend gateway. Merely exposing the static frontend cannot supply Auth or data APIs. Keep database connections and private runtime credentials off the public frontend.

## Client state

- `AuthContext` manages sessions and profile loading.
- `StockContext` manages watchlists, cached and live quotes, preferences, and price triggers.
- `FavouritesContext` persists the user's saved tickers.
- The Favourites page owns its quote refresh loop and reads cached prices independently.
- `useSubscription` interprets subscription identifiers and controls feature access.
- `usePortfolio` manages holdings, price refresh, and sector enrichment.

Dashboard automatic polling requires Premium Plus, the Profile toggle, an open market, and a visible tab. Favourites runs a separate visible-tab 5-second loop without that tier or market-hours gate. Manual refresh is distinct from automatic polling. The cache-write function validates authentication and input but does not enforce market hours itself.

## Market data

`fetchLivePrices` invokes `stock-proxy` with a symbols array and reads responses keyed by exchange and ticker. StockContext can run reference verification once per session. Missing fields must not be described as guaranteed available or as proof of a failed fetch: indices and illiquid instruments differ from ordinary equities.

`upsert-stock-prices` writes `cached_stock_prices`. It no longer appends chart history. A legacy `stock_price_history` definition remains in the baseline; there is no stock-history chart in the current UI.

## Weekly summary and portfolio insights

- A trigger on holdings records each addition, removal, and edit in `portfolio_activity`. The `weekly-portfolio-summary` function saves an encrypted snapshot of holdings and cached prices, then compares it with the latest snapshot from before the week began.
- The summary text is written by an open-source model on NVIDIA NIM, called server-side and only on an explicit user action. The model order comes from saved preferences (`ai-model-settings`), and a failed model is skipped.
- The model receives plain symbols and numbers only, and its reply is checked before it is saved. Portfolio insights are calculated in code from the same facts, so each one traces to a recorded figure.
- Snapshots and reports are encrypted per user and readable only by the server role.

## Email and scheduling

Auth email requests and transactional messages enter pgmq queues. `process-email-queue` is a service-only worker with retry and rate-limit handling. `send-monthly-reports` separately selects eligible opted-in users and queues reports.

General email opt-in does not control monthly reports. Monthly reports require Premium-or-above eligibility, confirmed recipient identity, and no address suppression. The report currently summarizes account counts and cached movers; it is not a full ledger of historical portfolio returns or executed trades.

Configure scheduler destinations and credentials for the deployment. Historical migrations include environment-specific schedules. The baseline's queue dispatcher relies on deployment settings; do not assume it works on a new installation without configuration.

## Containers

The included Compose file contains nginx frontend delivery, PostgreSQL, and Mailpit only. Auth, PostgREST, the gateway, and functions are external to that file. See DEPLOYMENT.md before treating it as a production stack.

## Security boundaries

User-owned tables use database access policies. Roles reside in `public.user_roles` rather than editable user metadata. Function gateway checks and in-function checks are separate layers; `verify_jwt=false` does not mean every endpoint is public.

The legacy persistence helper is XOR-and-base64 obfuscation with a fixed client-side value, not industry-grade encryption. Favourites and portfolio fields are stored as structured records. Do not describe all user data as encrypted or make confidentiality guarantees based on that helper.

## Operational checks

- Frontend: `GET /healthz` in the nginx container.
- Backend: verify sign-in and an authorized data read.
- Quotes: invoke `stock-proxy` with a valid symbols array.
- Email: inspect queued messages, delivery logs, and retry behavior.
- Restores: test an existing user's saved data, not only an empty account.

Network access remains necessary for external quotes, Google sign-in, and payments. No service worker or complete air-gapped package is included.
