# Changelog

## 2026-12-16

### Added
- Evidence-based portfolio insights beside the weekly summary. Each insight is labeled, states a recorded figure, and shows its evidence. Insights are calculated by the app and contain no buy or sell advice.
- Data and privacy section in the in-app documentation, and weekly summary data handling notes in `README.md`.

### Changed
- The weekly summary is shorter and limited to the week's figures. Replies with opinion or outlook wording are discarded.

### Hosting
- The weekly summary and model status call NVIDIA directly when `NVIDIA_NIM_API_KEY` is set, so they work outside Lovable Cloud.
- A weekly record that cannot be read with the current encryption key is treated as absent instead of failing the request.
- `MIGRATION.md` now describes the move off Lovable Cloud step by step: data export and restore, keys, sign-in, scheduled jobs, and cutover checks.
- The move guide targets a self-hosted Supabase stack: server preparation, database version, function installation, sign-in settings, and upkeep.
- Account email links use `SUPABASE_PUBLIC_URL` when it is set, because a self-hosted stack's internal address cannot be opened in a browser.
- In-app troubleshooting entries are written for users of the app rather than for operators.

## Current implementation notes

- Favourites displays exchange-keyed quotes and refreshes every 5 seconds while visible.
- Dashboard automatic polling remains Premium Plus and market-hours dependent.
- Monthly reports require eligible Premium-or-above access and their independent Profile toggle.
- Stock detail charts and their snapshot/import functions have been removed. A legacy history table remains in the baseline.
- Documentation now separates included containers from required backend services and records offline, serialization, and migration limitations.

## 2026-08-07

### Changed
- The monthly activity report is now an independent preference. Turning off
  general email updates no longer disables it, and the report job selects
  recipients independently of general email opt-in. Current Premium eligibility checks are described below.
- Email sending is provider agnostic (`SMTP`, Resend, generic HTTP endpoint, or
  the legacy hosted API) and selected with `EMAIL_PROVIDER`.
- The auth email hook verifies Supabase "Send Email" hook requests with the
  Standard Webhooks scheme when `SEND_EMAIL_HOOK_SECRET` is set.
- Site name, site URL and sender identity moved from hard coded constants to
  `supabase/functions/_shared/site-config.ts`, driven by environment variables.
- Google sign in uses `supabase.auth.signInWithOAuth` directly.
- The dev only component tagger is loaded lazily, so builds succeed without it.

### Added
- `ARCHITECTURE.md`, `DEPLOYMENT.md`, `CHANGELOG.md`.
- `Dockerfile`, `docker/nginx.conf`, `docker-compose.yml` with health checks.
- Versioned migration system: `db/migrations/`, rollback scripts and
  `scripts/migrate.sh`, backed by the `public.schema_migrations` table.
- Full environment variable reference in `.env.example`.

### Removed
- `@lovable.dev/cloud-auth-js` and `src/integrations/lovable`.
- Hard coded cloud endpoints in the edge functions.

### Migration notes
Review MIGRATION.md before running `./scripts/migrate.sh up`. The runner reapplies the baseline, including function and policy definitions. The available rollback removes only a migration ledger row, not the preference column or application behavior.
