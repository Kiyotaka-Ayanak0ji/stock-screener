# Deployment guide

Deploy the static frontend and its compatible backend separately. The current managed project uses Lovable Cloud. Standalone deployment requires its own configured backend; changing frontend values alone does not install one. To move the existing installation with its accounts and records, follow MIGRATION.md first.

## Local development

```sh
npm install
cp .env.example .env
npm run dev
```

In a standalone checkout, configure real public connection values before opening the app. For a local backend, run the compatible backend CLI with Docker and serve the functions separately. See Setup.md.

## Frontend container

The Dockerfile builds the Vite application with Node.js 20 and serves `dist/` with nginx. Public connection values are build arguments, not private secrets:

```sh
docker build \
  --build-arg VITE_SUPABASE_URL=http://localhost:54321 \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY="$PUBLIC_BACKEND_KEY" \
  --build-arg VITE_SUPABASE_PROJECT_ID=local \
  -t equityiq-web:latest .
docker run -d -p 8080:80 equityiq-web:latest
```

Use the actual reachable backend address for production. Rebuild after changing public connection values. `GET /healthz` checks frontend delivery, not database or authentication health.

## Included Compose services

```sh
docker compose up -d --build
```

| Service | Host port | Purpose |
| --- | --- | --- |
| `web` | 8080 | Frontend served by nginx |
| `db` | 5432 | PostgreSQL with a persistent volume |
| `mail` | 1025 and 8025 | Local SMTP capture and Mailpit inbox |

This file does not include Auth, PostgREST, a gateway, or the Deno runtime. It is not a complete application deployment. Run the remaining compatible backend services separately and configure a common network. Do not run a second database on the same host port as a local backend stack.

Replace development database credentials, keep database ports private in production, and do not use Mailpit as an external delivery service. `SMTP_HOST=mail`, port 1025, and TLS disabled apply only when the function runtime shares that Docker network.

## Production backend

1. Provision and configure the compatible services described in ARCHITECTURE.md.
2. Restore the data export, or apply migrations to an empty database, as described in MIGRATION.md.
3. Deploy functions and configure private runtime credentials.
4. Configure email confirmation, Google OAuth, permitted redirect URLs, and email transport.
5. Configure and verify required email schedules. Adapt environment-specific historical schedules before applying them.
6. Place the gateway and frontend behind HTTPS; keep database access private.

A self-hosted Supabase stack has no deploy command: functions are copied to the server and settings live in the stack's environment file. MIGRATION.md covers the server setup, function installation, sign-in settings, and routine upkeep.

## Static hosts

Build with `npm run build` and publish `dist/`. The included `vercel.json` supplies a rewrite for client-side routes. Other hosts need an equivalent fallback to `index.html` for application routes. Backend requests must reach the backend gateway, not the frontend fallback.

## Configuration

See Setup.md and `.env.example`. The example contains configuration suggestions, not production credentials. The runtime retains historical site and email defaults, so override branding explicitly. Private service credentials must never be compiled into the browser.

Set `NVIDIA_NIM_API_KEY` and `PORTFOLIO_SUMMARY_ENCRYPTION_KEY` for the weekly summary. Replace the social preview image address in `index.html` with one served from your own domain.

The template's `MONTHLY_REPORT_CRON_SECRET` is not read by the current report function; its shared-secret check uses the `app_settings` record described in API.md.

## Network and offline limits

Live market feeds, Google sign-in, and Razorpay require network access. SMTP capture can work on a private network, but real external delivery requires a reachable relay. The frontend has no service worker, so full offline loading is not guaranteed.

Deno functions import dependencies from remote package sources. Pre-cache or vendor required dependencies as part of an air-gapped deployment; the repository does not include a complete air-gapped distribution.

## Backups and restore

For an owner-controlled database connection:

```sh
pg_dump "$DATABASE_URL" -Fc -f /backups/equityiq.dump
```

Store backups privately, retain an off-host copy, and test restoration into an isolated compatible environment. Include identities, application records, storage objects if used, and configuration. A schema-only export does not preserve user data.

For managed deployments, use supported backup/export controls rather than assuming direct database access.

## Upgrade and rollback

1. Back up and test restore before applying changes.
2. Review migration differences, permissions, and scheduler destinations.
3. Deploy the tested application revision and functions.
4. Apply the chosen migration path and verify the resulting schema.
5. Test sign-in, persisted watchlists, favourites refresh, profile preferences, and report delivery.

Keep previous images and function revisions. The available monthly-preference rollback removes only a migration ledger entry; it is not a full behavior rollback. See MIGRATION.md.

## Monitoring

Monitor frontend availability, authenticated data access, database connections and storage, function failures, queue depth, and delivery failures in `email_send_log`. A successful static health check alone does not establish end-to-end application health.
