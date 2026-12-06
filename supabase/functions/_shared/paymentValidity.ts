/** Subscription dates are anchored to the verified payment, never a retry. */
export function paymentSubscriptionDates(createdAt: unknown, plan: string) {
  if (typeof createdAt !== "number" || !Number.isFinite(createdAt) || createdAt <= 0) {
    throw new Error("Invalid payment timestamp");
  }
  const start = new Date(createdAt * 1000);
  const days = ["yearly", "premium_yearly", "premium_plus_yearly"].includes(plan) ? 365 : 30;
  const end = new Date(start.getTime() + days * 86400000);
  return { startsAt: start.toISOString(), endsAt: end.toISOString() };
}