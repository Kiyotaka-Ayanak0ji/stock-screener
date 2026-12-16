// Single source of truth for plan features and limits.
// Keep this in sync with the gating logic in src/hooks/useSubscription.ts.

export const PLAN_LIMITS = {
  guest: { watchlists: 1, stocks: 20 },
  pro: { watchlists: 5, stocks: 20 },
  premium: { watchlists: 20, stocks: 50 },
  premium_plus: { watchlists: 50, stocks: 100 },
} as const;

export const PLAN_PRICING = {
  pro: { monthlyUsd: 5, yearlyUsd: 50 },
  premium: { monthlyUsd: 20, yearlyUsd: 200 },
  premium_plus: { monthlyUsd: 40, yearlyUsd: 400 },
} as const;

// Guest / Free tier — no signup payment.
export const GUEST_FEATURES = [
  "Up to 20 stocks in 1 watchlist",
  "Basic price data (NSE & BSE)",
  "Automatic data verification (cross-checked once per session)",
  "Transparent missing-data indicators (no silent zeros)",
  "Filter stocks by data completeness",
  "Sign in with Google or email",
  "Light & dark mode",
  "Mobile PWA (Install to home screen)",
] as const;

// Features Guest does NOT have (used for cross-out lists on Landing).
export const GUEST_LOCKED = [
  "Multiple watchlists",
  "Smart Alerts",
  "Advanced filters (Price, Volume, P/E, Market Cap)",
  "Price triggers & email alerts",
  "Event tags & notes",
  "Stock detail sheet with fundamentals",
  "Favourites page",
  "Weekly AI summary",
  "Export & sharing",
  "Portfolio dashboard",
  "Monthly activity report email",
] as const;

// Pro tier — what's included.
export const PRO_FEATURES = [
  "Up to 5 watchlists × 20 stocks each",
  "Real-time NSE & BSE price updates",
  "Column visibility customization",
  "Smart Alerts (session high/low breaks & volume spikes, with cooldowns)",
  "Mobile swipe gestures with Undo",
  "Favourites page & guided walkthrough",
  "Weekly AI summary with evidence-based portfolio insights, prepared on request (paid plans)",
  "AI model preferences (effort level, custom model, status check)",
] as const;

// Features Pro does NOT have — Premium-gated (used for cross-out on Pro card).
export const PRO_LOCKED = [
  "Advanced filters (Price, Volume, Market Cap, P/E)",
  "Price triggers with email alerts",
  "Event tags & personal notes",
  "Stock detail sheet with fundamentals & notes",
  "Export as Image & PDF",
  "Shareable watchlist links",
  "Portfolio dashboard with sector analysis",
  "Monthly activity report email",
] as const;

// Premium tier — everything in Pro plus these.
export const PREMIUM_EXTRAS = [
  "Up to 20 watchlists × 50 stocks each",
  "Advanced filters (Price, Volume, Market Cap, P/E)",
  "Price trigger alerts with email",
  "Event tagging & tracking",
  "Notes on stocks",
  "Stock detail sheet with fundamentals, notes & event tags",
  "Export as Image & PDF",
  "Shareable watchlist links",
  "Portfolio dashboard",
  "Sector allocation & diversity score",
  "Monthly activity report email (toggle in Profile)",
] as const;

// Premium Plus tier — everything in Premium plus these.
export const PREMIUM_PLUS_EXTRAS = [
  "Up to 50 watchlists × 100 stocks each",
  "Unlimited price trigger alerts",
  "Auto-refresh prices on reload (toggle in Profile)",
  "Beta access to new features",
  "Priority customer support",
] as const;

// Map a feature name (free-text passed into PremiumDialog) to the minimum tier
// required so the dialog can show the right call-to-action.
export type RequiredTier = "pro" | "premium" | "premium_plus";

export function inferRequiredTier(featureName?: string): RequiredTier {
  if (!featureName) return "pro";
  const f = featureName.toLowerCase();

  // Premium Plus only.
  if (f.includes("unlimited")) return "premium_plus";
  if (f.includes("auto-refresh") || f.includes("auto refresh")) return "premium_plus";

  // Premium-only features.
  const premiumKeywords = [
    "filter",
    "advanced filter",
    "price trigger",
    "trigger",
    "event tag",
    "tag",
    "note",
    "detail",
    "chart",
    "stock detail",
    "export",
    "image",
    "pdf",
    "share",
    "shareable",
    "portfolio",
    "sector",
    "p/e",
    "pe ratio",
  ];
  if (premiumKeywords.some((k) => f.includes(k))) return "premium";

  // Default — anything else (column visibility, extra watchlists, etc.) is Pro.
  return "pro";
}
