# Security architecture

- Generate share-link tokens with cryptographic randomness because they grant access to private snapshots.
- Shared price writes resolve quotes on the server and discard browser values because the cache is authoritative for all accounts.
- Anchor payment entitlements to verified payment timestamps because retries must never extend paid access.
- Keep unapplied security SQL in db/pending until the managed migration succeeds because prepared rules must not be mistaken for live protection.