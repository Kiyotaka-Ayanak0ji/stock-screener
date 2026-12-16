# EquityIQ

Stock watchlist, screening, alerts, and portfolio workspace for NSE, BSE, and SME equities.

## Table of contents

- [Overview](#overview)
- [Tech stack](#tech-stack)
- [Capabilities](#capabilities)
- [Routing](#routing)
- [Plans and limits](#plans-and-limits)
- [Architecture and documentation](#architecture-and-documentation)
- [Local development](#local-development)
- [Database migrations](#database-migrations)
- [Deployment](#deployment)
- [Security and privacy](#security-and-privacy)

## Overview

EquityIQ tracks 7,500+ NSE, BSE, and SME tickers in one workspace:

- Live price updates during IST market hours (09:15 to 15:30 IST, Monday to Friday) with cached values available when live data cannot be fetched. Favourites and manual refresh use separate refresh rules.
- Automatic once-per-session quote reconciliation across Yahoo Finance, Groww, and Screener.
- Multiple watchlists with custom columns, event tags, notes, and range filters (Price, Volume, Market Cap, P/E, and data completeness).
- Dedicated Favourites list with cached hydration and 5-second live price auto-refresh.
- User-defined price triggers with upper and lower bounds and optional email notifications.
- Portfolio dashboard with holdings, live P&L, sector allocation, and diversity metrics.
- Read-only share links, image/PDF exports, and installable PWA support.

The current installation uses Lovable Cloud. The app can also run on services you operate yourself: a self-hosted Supabase stack on your own server for accounts, data, and functions, and any static host for the frontend. [MIGRATION.md](MIGRATION.md) describes the move step by step, including how accounts and saved records are carried over. See also [`.env.example`](.env.example), [Setup.md](Setup.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [DEPLOYMENT.md](DEPLOYMENT.md).

## Tech stack

### Frontend
- **React 18** and **TypeScript 5**: application UI
- **Vite 5**: bundler and local development server
- **Tailwind CSS v3** and **shadcn/ui** (Radix primitives): styling and UI primitives
- **TanStack Query** and **React Context**: data fetching and client state
- **React Router v6**: client routing
- **Recharts**: portfolio allocation and P&L visualizations
- **Lucide React**: iconography
- **react-hook-form** and **Zod**: form state and schema validation
- **html2canvas** and **jsPDF**: image and PDF exports

### Backend
- **PostgreSQL** with Row Level Security (RLS) on every application table
- **Supabase Auth**: email/password with verification gate and Google OAuth
- **Deno Edge Functions**: market data proxies, payment verification, email delivery, and admin endpoints
- **pgmq** and **pg_cron**: queued email delivery and scheduled monthly reports

### Integrations
- **Razorpay**: subscription billing (UPI, cards, net banking)
- **Pluggable email transport**: SMTP (offline capable), Resend, or generic HTTP endpoint
- **Yahoo Finance, Groww, and Screener.in**: market data and sector sources
- **NVIDIA NIM**: hosted open-source models for the weekly summary text, called server-side with the owner's key (`NVIDIA_NIM_API_KEY` outside Lovable Cloud)

## Capabilities

- **Real-time stock data**: live quotes during IST market hours, manual Refresh Now, and Premium Plus 5-second auto-refresh on the dashboard.
- **Favourites**: star any ticker across watchlists and monitor live prices on `/favourites` with automatic 5-second refresh while the tab is visible.
- **Watchlists and filtering**: sort any column, toggle column visibility, attach notes and event tags, and filter by Price, Volume, Market Cap, P/E, and data completeness.
- **Stock detail sheet**: live OHLC, fundamentals (market cap, P/E, volume), personal notes, event tags, and quick actions.
- **Price triggers**: optional email notifications when a stock crosses a user-defined upper or lower bound.
- **Weekly AI summary and portfolio insights**: an on-request explanation of the week's portfolio and market changes on the dashboard (paid Pro and above), with labeled, evidence-based insights beside it. A summary is prepared only when the user presses Generate summary. Neither gives buy or sell advice.
- **AI model preferences**: effort level (Low, Medium, High), one optional custom model, and a model status check in Profile.
- **Monthly Activity Report**: optional monthly summary email (Premium and above), toggled independently from general email notifications in Profile.
- **Portfolio dashboard**: track buy price, quantity, real-time P&L, sector allocation, and diversity score.
- **Share and export**: read-only shareable watchlist links plus PNG and PDF exports.
- **Mobile PWA**: installable web app with bottom navigation and swipe gestures (swipe left to remove with 5-second Undo, swipe right to set a price trigger). No Electron or Capacitor build.

## Routing

| Route | Purpose | Access |
| --- | --- | --- |
| `/` | Landing page, capabilities, plans, interactive demo | Public |
| `/auth` | Email/password and Google OAuth sign-in and sign-up | Public |
| `/dashboard` | Main watchlist workspace | Authenticated |
| `/favourites` | Starred stocks with 5-second live price refresh | Authenticated |
| `/portfolio` | Holdings, live P&L, and sector allocation | Premium and above |
| `/profile` | Account preferences, email toggles, linked providers | Authenticated |
| `/profile/subscription` | Current plan and billing status | Authenticated |
| `/profile/password` | Password management | Authenticated |
| `/profile/reviews` | In-app user reviews | Authenticated |
| `/subscribe` | Plan selection and Razorpay checkout | Authenticated |
| `/admin` | User management, seeding universe, verification debug logs | Admin role |
| `/shared/:token` | Read-only shared watchlist snapshot | Public |
| `/docs`, `/documentation` | In-app searchable documentation | Public |
| `/faq`, `/support` | Frequently asked questions and support | Public |
| `/unsubscribe` | One-click email opt-out | Public |

## Plans and limits

New accounts start with a 15-day trial with Pro-level access.

| Plan | Watchlists | Stocks per watchlist | Pricing (USD) |
| --- | --- | --- | --- |
| **Guest (Free)** | 1 | 20 | Free |
| **Pro** | 5 | 20 | $5/mo or $50/yr |
| **Premium** | 20 | 50 | $20/mo or $200/yr |
| **Premium Plus** | 50 | 100 | $40/mo or $400/yr |
| **Lifetime** | 50 | 100 | Admin-assigned |

The client uses these limits. Database quota enforcement also exists, but legacy plan mappings in the baseline differ; review API.md before migration.

## Architecture and documentation

- [Setup.md](Setup.md): repository layout, frontend/backend boundaries, environment variables, and hosting steps
- [ARCHITECTURE.md](ARCHITECTURE.md): service map, communication flow, health checks, startup order, and scaling
- [API.md](API.md): database tables, RPCs, Edge Functions, request/response schemas, and frontend usage matrix
- [DEPLOYMENT.md](DEPLOYMENT.md): local development, Docker Compose, VPS setup, reverse proxy, HTTPS, backups, and upgrades
- [MIGRATION.md](MIGRATION.md): moving the app, its accounts, and its saved records from Lovable Cloud to a self-hosted Supabase stack
- [CHANGELOG.md](CHANGELOG.md): release notes

## Local development

Prerequisites: Node.js 20+, npm 10+, and a compatible backend including Auth, the data API, PostgreSQL, and a Deno function runtime.

```sh
git clone <your-repo-url> equityiq
cd equityiq
npm install
cp .env.example .env
npx supabase link --project-ref <project-ref>
npx supabase db push
npx supabase functions deploy
npm run dev
```

The development server runs at `http://localhost:8080`.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server on port 8080 |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npm run test` | Run the Vitest test suite |
| `npm run test:watch` | Run Vitest in watch mode |

## Database migrations

The baseline schema lives in `supabase/migrations/00000000000000_production_baseline.sql`. It preserves table rows but replaces functions, policies, and triggers. Review later migrations and test a restore before applying it to an existing installation.

Versioned upgrades live in `db/migrations/` with matching rollbacks in `db/migrations/rollback/`, tracked in `public.schema_migrations`:

```sh
./scripts/migrate.sh status
./scripts/migrate.sh up
./scripts/migrate.sh down <version>
```

The most recent changes (weekly summary tables, model preferences, and plan access rules) live in `drizzle/migrations/` and are not applied by `scripts/migrate.sh`. A database restored from a Lovable Cloud export already contains the full structure, so no migration needs to run on it. See [MIGRATION.md](MIGRATION.md).

## Deployment

- **Frontend**: build `npm run build` and deploy `dist/` to Vercel (`vercel.json` handles SPA rewrites), Netlify, Cloudflare Pages, or the included `Dockerfile` (nginx). Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_SUPABASE_PROJECT_ID` at build time.
- **Backend**: apply migrations (`npx supabase db push` or `./scripts/migrate.sh up`), deploy Edge Functions (`npx supabase functions deploy`), and configure secrets and Auth redirect URLs. When moving an existing installation, restore the data export instead of applying migrations.
- **Containers**: the included Compose configuration starts PostgreSQL, Mailpit capture, and the nginx-served frontend. Auth, the data gateway, and functions must be supplied separately. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Security and privacy

- The legacy watchlist, column, note, and trigger helper uses XOR-and-base64 obfuscation, not secure encryption. Favourites and holdings are structured records. Database access policies provide the primary ownership boundary.
- Email verification is enforced before dashboard access.
- Row Level Security (RLS) is enabled on every public table; roles are stored in `public.user_roles` and checked via `private.has_role`.
- Payments are processed through Razorpay; card details never reach application servers.
- Weekly summary data handling:
  - The `weekly-portfolio-summary` function builds the week's facts from saved holdings, recorded portfolio activity (`portfolio_activity`), and cached stock and index prices. Historical prices are never reconstructed from current quotes.
  - The model receives only plain market symbols, quantities, prices, value figures, counts, and dates (`factsForModel`). Names, email addresses, account identifiers, and notes are not sent. Saved names that are not plain symbols are left out.
  - Model replies pass `checkSummaryText` before they are saved. A reply with advice, opinion or outlook wording, links, code, or leaked instructions is discarded and the next model is tried.
  - Portfolio insights are calculated by `portfolioInsights` from the same facts. No model writes them.
  - Weekly snapshots and saved summaries are encrypted per user with authenticated encryption (`PORTFOLIO_SUMMARY_ENCRYPTION_KEY`) and stored in tables that only the server role can read. They are not written to browser storage.
  - A model is called only on an explicit user action. There is no schedule and no automatic retry.
- Non-critical emails respect `email_opt_in`, Monthly Activity Reports respect `monthly_report_opt_in`, and all emails include one-click unsubscribe links.
