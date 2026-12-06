interface Subscription {
  plan?: string | null;
  status?: string | null;
  subscription_ends_at?: string | null;
}

export function hasPremiumEntitlement(subscription: Subscription | null, now = Date.now()): boolean {
  if (!subscription) return false;
  if (subscription.plan === "lifetime" || subscription.status === "lifetime") return true;
  if (subscription.status !== "active") return false;
  if (subscription.subscription_ends_at && !(Date.parse(subscription.subscription_ends_at) > now)) return false;
  return ["premium_monthly", "premium_yearly", "yearly", "annual", "premium_plus_monthly", "premium_plus_yearly"].includes(subscription.plan ?? "");
}