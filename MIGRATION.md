# Moving EquityIQ off Lovable Cloud

This guide moves the app, its accounts, and its saved records from Lovable Cloud to services you run yourself. The destination is a self-hosted Supabase stack on your own server for accounts, data, and functions, with the frontend on any static host (the repository includes `vercel.json`) or on the same server.

Rehearse every step on a test server first. Keep Lovable Cloud running until the checks in "Cutover" pass. Removing the Lovable Cloud database deletes its exports and stored files.

Self-hosting means you are responsible for backups, updates, HTTPS, and uptime. "Running the server" at the end of this guide lists the routine work.

The exact setting names below follow the official Supabase self-hosting files at the time of writing. Confirm each one against the version you install: <https://supabase.com/docs/guides/self-hosting/docker>.

## What moves, and how

| Part | How it moves | Notes |
| --- | --- | --- |
| Application code | Git repository | Frontend, functions, and migration files |
| Database structure and records | Lovable Cloud database export | One file, restored with `pg_restore` |
| User accounts | Same export | Includes password hashes, so users keep their passwords. Everyone signs in again after the move |
| Function code | `supabase/functions/` | Copied to the server by you; not part of the export |
| Private keys and settings | Entered again by you | Lovable Cloud never shows saved values, and the export does not contain them |
| Sign-in settings | Set again by you in the stack's environment file | Email confirmation, Google credentials, site and redirect addresses |
| Scheduled jobs | Reviewed and pointed at the new server | The export carries the old addresses |
| Stored files | Not applicable | The app does not use file storage |

## 1. Export the data

In Lovable: **More → Database → Manage → Settings → Export project data → Export data → Database → Export → Start export**. Download the file from the emailed link or from **More → Storage**.

- The database must be running when the export starts.
- One export can be requested every 24 hours. Take the final export after writes have stopped (see "Cutover").
- The file is a compressed PostgreSQL custom-format archive. Extract it first if it arrives inside a `.zip`. Use PostgreSQL 16 or newer client tools.
- Store the file privately. It contains account email addresses and password hashes.

## 2. Prepare the server

1. Use a Linux server with Docker and Docker Compose, a domain name, and enough disk space for the database and its backups.
2. Download the official self-hosting files (the `docker` folder of the Supabase repository) and copy its example environment file to `.env`.
3. Replace every default secret in `.env` before the first start: `POSTGRES_PASSWORD`, `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY`, and the dashboard login (`DASHBOARD_USERNAME`, `DASHBOARD_PASSWORD`). `ANON_KEY` and `SERVICE_ROLE_KEY` are tokens signed with `JWT_SECRET`, so generate all three together. The defaults are public and must never reach production.
4. Set the public addresses: `API_EXTERNAL_URL` and `SUPABASE_PUBLIC_URL` to the backend's HTTPS address (for example `https://api.example.com`), and `SITE_URL` to the app's address.
5. Match the database version. The Lovable Cloud database runs PostgreSQL 17.6, and an export taken from version 17 is not guaranteed to restore into an older version. Run the PostgreSQL 17 database image in the stack, and confirm with `select version();` after it starts.
6. Confirm the extensions the app relies on are available: `pg_cron` (1.6), `pg_net`, `pgmq` (1.5), and Vault (`supabase_vault`). They back the email queue and the scheduled jobs. Check with `select name, default_version from pg_available_extensions where name in ('pg_cron','pg_net','pgmq','supabase_vault');`.
7. Put a reverse proxy with HTTPS in front of the gateway (port 8000 by default). Keep the database port and the admin dashboard off the public internet.
8. Do not run the repository migrations on a database that will receive the export. The export already carries the full structure, and running both creates duplicates.

The `docker-compose.yml` in this repository is a small development helper (database, mail capture, frontend). It is not the Supabase stack and must not run beside it on the same ports.

For an empty installation with no records to keep, apply the structure from files instead, in this order: `supabase/migrations/`, then `db/migrations/`, then `drizzle/migrations/` (weekly summary tables, model preferences, and plan access rules). `scripts/migrate.sh` covers the first two only. This path has not been tested end to end; review each file and the resulting access rules before use.

## 3. Restore the export

```sh
pg_restore --list equityiq.backup > contents.txt
```

Run the restore from the server itself, or through a private connection, as the `postgres` user of the stack's database. Read the listing before restoring anything. A freshly started stack already contains its own `auth` structure, roles, and extensions, so restoring the whole archive unchanged can conflict with them. Use the selective options of `pg_restore` to restore the application objects in `public` and `private` and the account records in `auth`. Do not add `--clean` without reviewing its effect: it drops the objects being restored.

Follow the current walkthrough for this restore: <https://docs.lovable.dev/tips-tricks/external-deployment-hosting>. The exact command depends on the destination's state, which is why a rehearsal on a test server is required. That walkthrough is written for a hosted Supabase project; the restore commands apply to a self-hosted database in the same way.

After the restore, compare record counts on both sides. Run this in each database and compare the results:

```sql
select 'accounts' as item, count(*) from auth.users
union all select 'profiles', count(*) from public.profiles
union all select 'subscriptions', count(*) from public.user_subscriptions
union all select 'roles', count(*) from public.user_roles
union all select 'preferences', count(*) from public.user_preferences
union all select 'watchlists', count(*) from public.user_watchlists
union all select 'favourites', count(*) from public.user_favourites
union all select 'holdings', count(*) from public.portfolio_holdings
union all select 'portfolio activity', count(*) from public.portfolio_activity
union all select 'shared watchlists', count(*) from public.shared_watchlists
union all select 'reviews', count(*) from public.app_reviews
union all select 'tracked stocks', count(*) from public.stock_universe
union all select 'saved prices', count(*) from public.cached_stock_prices
union all select 'model preferences', count(*) from public.ai_model_preferences
order by 1;
```

Then confirm that access rules arrived with the tables: every table in `public` must have row level security enabled, and the tables `portfolio_activity`, `portfolio_weekly_snapshots`, `portfolio_weekly_summaries`, and `ai_model_preferences` must be readable by the server role only.

Account identifiers must stay the same. Every saved record points at its owner's identifier, so creating a fresh account with the same email does not recover that person's data.

## 4. Install the functions

A self-hosted stack has no deploy command. Functions are files on the server, served by the stack's function service.

1. Copy every folder in `supabase/functions/`, including `_shared`, into the stack's `volumes/functions/` folder. Keep the stack's own `main` folder: it receives each request and passes it to the named function.
2. Restart the function service (`docker compose restart functions`).
3. Repeat both steps whenever function code changes.

`supabase link` and `supabase functions deploy` do not apply here, and the per-function settings in `supabase/config.toml` are not read by a self-hosted stack. Request checking is one switch for all functions: `FUNCTIONS_VERIFY_JWT` in `.env`.

Set it to `false`. Several functions are called without a sign-in token by design: account emails (`auth-email-hook`), unsubscribe links (`handle-email-unsubscribe`), scheduled jobs (`send-monthly-reports`, `seed-stock-universe`), and shared watchlist links (`get-shared-watchlist`). With the switch on, those requests are refused before the function runs. Every function in this repository checks its caller in its own code (a signed-in user, the server key, a shared secret, or a signature), so the switch is not the access boundary. If you add a function later, give it the same check.

After installing, call each function from the app as a visitor and as a signed-in user.

## 5. Enter private keys and settings

Add these to the environment of the function service in the stack's `docker-compose.yml` (with the values kept in `.env`), then restart the service. Values saved in Lovable Cloud cannot be read back, so take each one from the service that issued it.

| Setting | Purpose | Source |
| --- | --- | --- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Payments | Razorpay dashboard |
| `GROWW_API_TOKEN` | Optional market data source | Groww |
| `NVIDIA_NIM_API_KEY` | Weekly summary text and model status | NVIDIA. With this key the functions call NVIDIA directly |
| `PORTFOLIO_SUMMARY_ENCRYPTION_KEY` | Encrypts weekly snapshots and saved summaries | Generate a new long random value |
| `SITE_NAME`, `SITE_URL` | Email branding and links | Your production address |
| `MAIL_FROM_DOMAIN`, `MAIL_SENDER_DOMAIN`, `MAIL_FROM_ADDRESS` | Sender identity | Your verified sending domain |
| `EMAIL_PROVIDER` and its transport settings | Email delivery (`smtp`, `resend`, or `http`) | Your email provider |
| `SEND_EMAIL_HOOK_SECRET` | Verifies account email requests | The same value you give the Auth service in step 6 |
| `SUPABASE_PUBLIC_URL` | Public backend address used in confirmation and reset links | Your backend's HTTPS address |

Set `SITE_URL` and the sender values explicitly. Without them, emails fall back to the previous site address and sender domain.

Inside the stack, `SUPABASE_URL` is an internal address that browsers cannot open. Set `SUPABASE_PUBLIC_URL` for the function service so links in account emails use the public address. The stack supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_DB_URL` itself.

`LOVABLE_API_KEY` and `UDC_NVIDIA_NIM_API_KEY` exist only on Lovable Cloud and are not needed elsewhere.

### Weekly summary records and the encryption key

The current encryption key cannot be exported. Weekly snapshots and saved summaries written with it stay in the database but cannot be read with a new key. The app treats an unreadable record as absent: the first summary after the move has no week-over-week comparison, and a summary already prepared for the current week can be prepared again. Portfolio activity, holdings, and all other records are not affected.

## 6. Configure sign-in

Sign-in is configured through the stack's `.env` and the Auth service's environment in `docker-compose.yml`. Restart the Auth service after each change.

1. Email and password: `ENABLE_EMAIL_SIGNUP=true` and `ENABLE_EMAIL_AUTOCONFIRM=false`, so new accounts must confirm their email.
2. Addresses: `SITE_URL` for production, and `ADDITIONAL_REDIRECT_URLS` for any others such as `http://localhost:8080`.
3. Google sign-in: create your own Google OAuth client and add `<API_EXTERNAL_URL>/auth/v1/callback` as its redirect address. Then add to the Auth service: `GOTRUE_EXTERNAL_GOOGLE_ENABLED=true`, `GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID`, `GOTRUE_EXTERNAL_GOOGLE_SECRET`, and `GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI` set to that same callback address.
4. Account emails: add `GOTRUE_HOOK_SEND_EMAIL_ENABLED=true`, `GOTRUE_HOOK_SEND_EMAIL_URI` (the address of the `auth-email-hook` function as the Auth service reaches it inside the stack), and `GOTRUE_HOOK_SEND_EMAIL_SECRETS` (a value in the form `v1,whsec_<base64 secret>`). Give the function service the same value as `SEND_EMAIL_HOOK_SECRET`.

Signing keys change with the move, so every user signs in again once. Passwords stay the same.

## 7. Review scheduled jobs

List the restored jobs with `select jobname, schedule, command from cron.job;`. Each one calls an address in the old project and may embed an old key. The database sends these requests itself, so use an address the database container can reach.

| Job | Action |
| --- | --- |
| `monthly-activity-report` | Reschedule with the new function address. It sends the `x-cron-secret` stored in `app_settings.monthly_report_cron_secret`, which arrives with the data |
| `seed-stock-universe-process` | Reschedule with the new function address and the new `SERVICE_ROLE_KEY` |
| `backfill-price-history-hourly` | Remove. It calls a chart function that no longer exists |
| Email queue worker | Created on demand when an email is queued. Store the new `SERVICE_ROLE_KEY` in Vault under `email_queue_service_role_key` and confirm that queued emails are delivered |

Start the email worker only after reviewing queued messages, so that nothing queued before the move is sent twice.

## 8. Run the frontend

```sh
cp .env.example .env    # then set the three VITE_ values
npm install
npm run dev             # http://localhost:8080
npm run build           # production output in dist/
```

| Value | Set it to |
| --- | --- |
| `VITE_SUPABASE_URL` | The backend's public HTTPS address (the same as `SUPABASE_PUBLIC_URL`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The stack's `ANON_KEY` |
| `VITE_SUPABASE_PROJECT_ID` | Any short label, for example `equityiq` |

These values are compiled into the build, so rebuild after changing them. Never put `SERVICE_ROLE_KEY` in the frontend. On Vercel, set the same three values as environment variables; `vercel.json` already routes page addresses to the app. To serve the frontend from your own server instead, build the included `Dockerfile` (see DEPLOYMENT.md). Replace the preview image address in `index.html` (`og:image` and `twitter:image`) with an image served from your own domain.

## Cutover

1. Announce a short maintenance window and stop using the Lovable-hosted app.
2. Take the final export and restore it on the production server.
3. Compare record counts.
4. Check the following on the new installation:
   - An existing user signs in with their current password and sees their watchlists, favourites, notes, alerts, and holdings.
   - A second account cannot read the first account's records.
   - Plan limits still apply: trial and expired accounts are refused the changes described in `README.md`.
   - A new account receives its confirmation email, and the link in it opens over your public address.
   - Google sign-in completes.
   - A test payment activates the plan once.
   - The weekly summary can be prepared and model status can be checked.
   - The monthly report job and the email queue each run once, with no duplicates.
5. Point your domain at the new frontend.

Keep the export file and the Lovable project unchanged until every check passes.

## Running the server

- Back up the database every day with `pg_dump` in custom format, keep copies off the server, and test a restore regularly.
- Back up the stack's `.env` and `docker-compose.yml` privately. Losing `JWT_SECRET` signs everyone out; losing `PORTFOLIO_SUMMARY_ENCRYPTION_KEY` makes saved weekly records unreadable.
- Update the stack's images on a schedule, after reading the release notes and taking a backup.
- Renew HTTPS certificates automatically, and keep the database port and admin dashboard private.
- Watch disk space, failed function requests, and delivery failures in `email_send_log`.

## Rollback

Before cutover, rollback is simply continuing to use Lovable Cloud. After cutover, records written on the new installation exist only there, so returning requires a planned reverse move rather than a switch. `./scripts/migrate.sh down 20260807120000` removes one bookkeeping row only and is not a data rollback.

## Saved-record formats

Watchlists, columns, notes, and price triggers saved through `src/lib/stockData.ts` use a legacy reversible encoding (XOR and base64). It is not strong encryption; database access rules are the ownership boundary. Keep the format unchanged during the move so existing records stay readable.
