# Security architecture

- Generate share-link tokens with cryptographic randomness because they grant access to private snapshots.
- Shared price writes resolve quotes on the server and discard browser values because the cache is authoritative for all accounts.
- Anchor payment entitlements to verified payment timestamps because retries must never extend paid access.
- Keep unapplied security SQL in db/pending until the managed migration succeeds because prepared rules must not be mistaken for live protection.
- Keep weekly-summary authorization, trusted quote aggregation, and NVIDIA calls server-side because browser subscription caches cannot grant paid access.
- Encrypt weekly financial snapshots and reports with per-user authenticated encryption, and claim one report per user and week in the database to prevent cross-account leaks and duplicate inference.
- Record portfolio change metadata atomically through a holdings trigger, and never reconstruct unavailable historical prices from current quotes.