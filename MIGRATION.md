# Database migration and data preservation

Schema files define structure, not a backup of user records. Move account identities, application rows, function configuration, and any storage objects as separate parts of a controlled migration.

## Before migration

1. Back up the source using the tools and permissions available for that deployment.
2. Record the application revision, schema version, provider configuration, and scheduler definitions.
3. Test the restore in an isolated target before changing production settings.
4. Pause writes during the final copy or use a documented reconciliation process.

Lovable Cloud service credentials and its database password cannot be retrieved manually. Use supported export capabilities where available. A full migration cannot be promised without a complete, usable source export.

## Target requirements

Prepare a compatible backend with authentication, data API, PostgreSQL, and function runtime. The baseline references Auth objects and uses email queue and scheduling integrations. Creating API roles on plain PostgreSQL does not install those services or dependencies.

The included Docker Compose file is not a complete backend stack; see DEPLOYMENT.md.

## Schema paths

- `supabase/migrations/` contains a consolidated baseline and historical migrations.
- `db/migrations/` contains additional versioned upgrades.
- `scripts/migrate.sh up` reapplies the baseline, then applies pending additional upgrades.
- The migration files themselves record versions in `public.schema_migrations`.

These paths are not interchangeable. Review the baseline and later historical changes before choosing a deployment path. Historical scheduling definitions can contain environment-specific destinations; adapt them to the target rather than replaying them blindly.

For a prepared, owner-controlled target with `DATABASE_URL` set:

```sh
./scripts/migrate.sh status
./scripts/migrate.sh up
```

The baseline preserves table rows but recreates policy and trigger definitions and replaces functions. It is not a guaranteed no-op and is not a complete security snapshot of every later migration. Run with appropriate privileges, stop on errors, and validate resulting grants and policies.

## Account and row preservation

Preserve authentication user IDs where the supported migration process allows it. Application rows reference those IDs. Creating a new account with the same email does not automatically recover the old identity or its data.

If identities must change, create and validate an explicit old-to-new ID mapping before importing owner-linked rows. Do not disable integrity checks simply to make an import pass.

Import in dependency order: authentication identities, profiles, then related preferences, subscriptions, roles, watchlists, favourites, holdings, reviews, and shares. Include shared market caches and email infrastructure only when appropriate. Avoid duplicate delivery by reviewing queued messages and unsubscribe state before starting workers.

Keep serialized payload formats compatible with `src/lib/stockData.ts`. Its current XOR-and-base64 helper is obfuscation, not secure cryptographic encryption. Preserve compatibility for existing payloads; do not silently re-encode records during a restore.

Back up object storage separately if the deployment uses it. Repair sequence values only for tables with sequence-backed identifiers and verify row counts after import.

## Functions and configuration

Deploy the checked-in `supabase/functions/` source using the target runtime's supported procedure. Set private credentials in that runtime, not in the frontend bundle. Configure sender identity, Auth URLs, Google credentials, and the email hook for the target.

The monthly report accepts a service caller, an admin, or a matching `x-cron-secret` checked against `app_settings.monthly_report_cron_secret`. Configure one scheduler for that job. The general email queue worker is a separate service-only endpoint.

Do not recreate removed chart snapshot or history import jobs.

## Cutover

Configure the standalone frontend's public backend connection values and rebuild. Verify:

- An existing user can sign in and read the original watchlists and preferences.
- Favourites, notes, holdings, subscriptions, roles, and reviews match the source.
- Cross-user access is denied.
- General email opt-in and monthly report opt-in remain independent.
- Test payments and queue delivery work without duplicate jobs.

Keep the source backup and previous application revision until these checks pass.

## Rollback

```sh
./scripts/migrate.sh down 20260807120000
```

The checked-in rollback for this version removes the bookkeeping row only. It keeps the preference column and does not restore earlier application behavior. Redeploying earlier code is a separate action. Restore a tested backup when a schema or data rollback is needed; do not claim rollback safety from the presence of a script alone.
