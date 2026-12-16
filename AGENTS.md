# Security architecture

- Generate share-link tokens with cryptographic randomness because they grant access to private snapshots.
- Shared price writes resolve quotes on the server and discard browser values because the cache is authoritative for all accounts.
- Anchor payment entitlements to verified payment timestamps because retries must never extend paid access.
- Keep unapplied security SQL in db/pending until the managed migration succeeds, then remove it, because prepared rules must not be mistaken for live protection.
- Keep weekly-summary authorization, trusted quote aggregation, and NVIDIA calls server-side because browser subscription caches cannot grant paid access.
- Encrypt weekly financial snapshots and reports with per-user authenticated encryption, and claim one report per user and week in the database to prevent cross-account leaks and duplicate inference.
- Record portfolio change metadata atomically through a holdings trigger, and never reconstruct unavailable historical prices from current quotes.
- Resolve the AI model order from supabase/functions/_shared/aiModels.ts using server-saved settings, and treat a failed model as a skipped attempt, because one unavailable model must not fail a request or change saved data.
- Send model prompts only through factsForModel and accept replies only through checkSummaryText in supabase/functions/_shared/weeklyPortfolio.ts, because saved names are user-controlled text and model output is untrusted.
- Resolve who may look up or refresh a stock through supabase/functions/_shared/symbolRules.ts and knownSymbols.ts (visitors: tracked stocks and indices; signed-in users: also their saved stocks for shared cache writes), because request-chosen symbols must not drive outside lookups or shared data freely.
- Enforce plan and trial limits in database policies and triggers that call the private access helpers, because screen-level checks can be bypassed.
- Build portfolio insights with portfolioInsights in supabase/functions/_shared/weeklyPortfolio.ts from the weekly facts, never from model output, because every insight must trace to a recorded figure.
- Reach NVIDIA only through nvidiaRoute in supabase/functions/_shared/nvidia.ts, and treat an unreadable encrypted weekly record as absent, because the app must run both on Lovable Cloud and on self-managed hosting where keys differ.
- Build links placed in emails from SUPABASE_PUBLIC_URL, falling back to SUPABASE_URL, because on a self-hosted stack SUPABASE_URL is an internal address browsers cannot open.
