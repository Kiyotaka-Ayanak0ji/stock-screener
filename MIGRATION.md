# Moving EquityIQ off Lovable Cloud

This guide moves the app, its accounts, and its saved records from Lovable Cloud to services you run yourself. The destination assumed here is a Supabase project you own for accounts, data, and functions, with the frontend on any static host (the repository includes `vercel.json`).

Rehearse every step against a test project first. Keep Lovable Cloud running until the checks in "Cutover" pass. Removing the Lovable Cloud database deletes its exports and stored files.

## What moves, and how

| Part | How it moves | Notes |
| --- | --- | --- |
| Application code | Git repository | Frontend, functions, and migration files |
| Database structure and records | Lovable Cloud database export | One file, restored with `pg_restore` |
| User accounts | Same export | Includes password hashes, so users keep their passwords. Everyone signs in again after the move |
| Function code | `supabase/functions/` | Deployed by you; not part of the export |
| Private keys and settings | Entered again by you | Lovable Cloud never shows saved values, and the export does not contain them |
| Sign-in settings | Configured again by you | Email confirmation, Google credentials, site and redirect addresses |
| Scheduled jobs | Reviewed and pointed at the new project | The export carries the old addresses |
| Stored files | Not applicable | The app does not use file storage |

## 1. Export the data

In Lovable: **More → Database → Manage → Settings → Export project data → Export data → Database → Export → Start export**. Download the file from the emailed link or from **More → Storage**.

- The database must be running when the export starts.
- One export can be requested every 24 hours. Take the final export after writes have stopped (see "Cutover").
- The file is a compressed PostgreSQL custom-format archive. Extract it first if it arrives inside a `.zip`. Use PostgreSQL 16 or newer client tools.
- Store the file privately. It contains account email addresses and password hashes.

## 2. Prepare the destination

1. Create the Supabase project and note its address, public key, and database connection string.
2. Make sure the extensions the app relies on are available: `pg_cron`, `pg_net`, `pgmq`, and Vault. They back the email queue and the scheduled jobs.
3. Do not run the repository migrations on a project that will receive the export. The export already carries the full structure, and running both creates duplicates.

For an empty installation with no records to keep, apply the structure from files instead, in this order: `supabase/migrations/`, then `db/migrations/`, then `drizzle/migrations/` (weekly summary tables, model preferences, and plan access rules). `scripts/migrate.sh` covers the first two only. This path has not been tested end to end; review each file and the resulting access rules before use.

## 3. Restore the export

```sh
pg_restore --list equityiq.backup > contents.txt
```

Read the listing before restoring anything. A new Supabase project already contains its own `auth` structure, roles, and extensions, so restoring the whole archive unchanged can conflict with them. Use the selective options of `pg_restore` to restore the application objects in `public` and `private` and the account records in `auth`. Do not add `--clean` without reviewing its effect: it drops the objects being restored.

Follow the current walkthrough for this restore: <https://docs.lovable.dev/tips-tricks/external-deployment-hosting>. The exact command depends on the destination's state, which is why a rehearsal on a test project is required.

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

## 4. Deploy the functions

```sh
npx supabase link --project-ref <your-project-ref>
npx supabase functions deploy
```

`supabase/config.toml` lists the functions that accept requests without a platform-verified sign-in token. Functions not listed there use the platform default. After deploying, call each function from the app as a visitor and as a signed-in user. If the platform rejects a request before the function runs, deploy that function with `--no-verify-jwt` only after confirming that its code checks the caller.

## 5. Enter private keys and settings

Set these as function secrets on the destination. Values saved in Lovable Cloud cannot be read back, so take each one from the service that issued it.

| Setting | Purpose | Source |
| --- | --- | --- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Payments | Razorpay dashboard |
| `GROWW_API_TOKEN` | Optional market data source | Groww |
| `NVIDIA_NIM_API_KEY` | Weekly summary text and model status | NVIDIA. With this key the functions call NVIDIA directly |
| `PORTFOLIO_SUMMARY_ENCRYPTION_KEY` | Encrypts weekly snapshots and saved summaries | Generate a new long random value |
| `SITE_NAME`, `SITE_URL` | Email branding and links | Your production address |
| `MAIL_FROM_DOMAIN`, `MAIL_SENDER_DOMAIN`, `MAIL_FROM_ADDRESS` | Sender identity | Your verified sending domain |
| `EMAIL_PROVIDER` and its transport settings | Email delivery (`smtp`, `resend`, or `http`) | Your email provider |
| `SEND_EMAIL_HOOK_SECRET` | Verifies account email requests | The destination's send-email hook |

Set `SITE_URL` and the sender values explicitly. Without them, emails fall back to the previous site address and sender domain.

`LOVABLE_API_KEY` and `UDC_NVIDIA_NIM_API_KEY` exist only on Lovable Cloud and are not needed elsewhere.

### Weekly summary records and the encryption key

The current encryption key cannot be exported. Weekly snapshots and saved summaries written with it stay in the database but cannot be read with a new key. The app treats an unreadable record as absent: the first summary after the move has no week-over-week comparison, and a summary already prepared for the current week can be prepared again. Portfolio activity, holdings, and all other records are not affected.

## 6. Configure sign-in

1. Enable email and password sign-in with email confirmation.
2. Set the site address and the permitted redirect addresses for local development and production.
3. For Google sign-in, create your own Google OAuth client, add the destination's callback address to it, and enter the client ID and secret in the destination's sign-in settings.
4. Point the send-email hook at the deployed `auth-email-hook` function and store its secret as `SEND_EMAIL_HOOK_SECRET`.

## 7. Review scheduled jobs

List the restored jobs with `select jobname, schedule, command from cron.job;`. Each one calls an address in the old project and may embed an old key.

| Job | Action |
| --- | --- |
| `monthly-activity-report` | Reschedule with the new function address. It sends the `x-cron-secret` stored in `app_settings.monthly_report_cron_secret`, which arrives with the data |
| `seed-stock-universe-process` | Reschedule with the new function address and the new project's server key |
| `backfill-price-history-hourly` | Remove. It calls a chart function that no longer exists |
| Email queue worker | Created on demand when an email is queued. Store the new project's server key in Vault under `email_queue_service_role_key` and confirm that queued emails are delivered |

Start the email worker only after reviewing queued messages, so that nothing queued before the move is sent twice.

## 8. Run the frontend

```sh
cp .env.example .env    # then set the three VITE_ values to your project
npm install
npm run dev             # http://localhost:8080
npm run build           # production output in dist/
```

Public connection values are compiled into the build, so rebuild after changing them. On Vercel, set the same three values as environment variables; `vercel.json` already routes page addresses to the app. Replace the preview image address in `index.html` (`og:image` and `twitter:image`) with an image served from your own domain.

## Cutover

1. Announce a short maintenance window and stop using the Lovable-hosted app.
2. Take the final export and restore it.
3. Compare record counts.
4. Check the following on the new installation:
   - An existing user signs in with their current password and sees their watchlists, favourites, notes, alerts, and holdings.
   - A second account cannot read the first account's records.
   - Plan limits still apply: trial and expired accounts are refused the changes described in `README.md`.
   - A new account receives its confirmation email.
   - Google sign-in completes.
   - A test payment activates the plan once.
   - The weekly summary can be prepared and model status can be checked.
   - The monthly report job and the email queue each run once, with no duplicates.
5. Point your domain at the new frontend.

Keep the export file and the Lovable project unchanged until every check passes.

## Rollback

Before cutover, rollback is simply continuing to use Lovable Cloud. After cutover, records written on the new installation exist only there, so returning requires a planned reverse move rather than a switch. `./scripts/migrate.sh down 20260807120000` removes one bookkeeping row only and is not a data rollback.

## Saved-record formats

Watchlists, columns, notes, and price triggers saved through `src/lib/stockData.ts` use a legacy reversible encoding (XOR and base64). It is not strong encryption; database access rules are the ownership boundary. Keep the format unchanged during the move so existing records stay readable.
