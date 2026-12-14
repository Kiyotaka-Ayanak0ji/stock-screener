export interface PaidSubscription { plan?: string | null; status?: string | null; subscription_ends_at?: string | null }
const PAID_PLANS = ['monthly', 'pro_monthly', 'pro_yearly', 'premium_monthly', 'premium_yearly', 'yearly', 'annual', 'premium_plus_monthly', 'premium_plus_yearly'];
export function hasWeeklySummaryAccess(sub: PaidSubscription | null, now = Date.now()): boolean {
  if (!sub) return false;
  if (sub.plan === 'lifetime' || sub.status === 'lifetime') return true;
  return sub.status === 'active' && PAID_PLANS.includes(sub.plan ?? '') &&
    (!sub.subscription_ends_at || Date.parse(sub.subscription_ends_at) > now);
}
export function summaryWeek(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const day = ist.toISOString().slice(0, 10);
  ist.setUTCHours(0, 0, 0, 0);
  ist.setUTCDate(ist.getUTCDate() - (ist.getUTCDay() + 6) % 7);
  const start = new Date(ist.getTime() - 330 * 60_000);
  return { day, key: ist.toISOString().slice(0, 10), start: start.toISOString() };
}
export interface SavedHolding { id: string; ticker: string; exchange: string; quantity: number; buyPrice: number }
export interface SavedQuote { ticker: string; exchange: string; price: number; updatedAt: string }
export interface PortfolioSnapshot { asOf: string; holdings: SavedHolding[]; quotes: SavedQuote[]; market: SavedQuote[] }
export interface ActivityEvent { operation: string; occurred_at: string }
export function weeklyFacts(current: PortfolioSnapshot, baseline: PortfolioSnapshot | null, events: ActivityEvent[]) {
  const key = (q: SavedQuote | SavedHolding) => `${q.exchange}_${q.ticker}`;
  const value = (s: PortfolioSnapshot) => {
    const prices = new Map(s.quotes.map(q => [key(q), q.price]));
    const covered = s.holdings.filter(h => Number(prices.get(key(h))) > 0);
    return { value: covered.reduce((sum, h) => sum + h.quantity * (prices.get(key(h)) ?? 0), 0), covered: covered.length, total: s.holdings.length };
  };
  const currentValue = value(current);
  const baselineValue = baseline ? value(baseline) : null;
  const moves = (quotes: SavedQuote[], old: SavedQuote[]) => {
    const prices = new Map(old.map(q => [key(q), q.price]));
    return quotes.flatMap(q => {
      const previous = prices.get(key(q));
      return previous && previous > 0 && q.price > 0
        ? [{ ticker: q.ticker, exchange: q.exchange, percent: (q.price / previous - 1) * 100, from: previous, to: q.price, quoteAsOf: q.updatedAt }]
        : [];
    }).sort((a, b) => b.percent - a.percent);
  };
  return {
    asOf: current.asOf, baselineAsOf: baseline?.asOf ?? null,
    activity: { added: events.filter(e => e.operation === 'INSERT').length, removed: events.filter(e => e.operation === 'DELETE').length, changed: events.filter(e => e.operation === 'UPDATE').length },
    portfolio: { currentValue: currentValue.value, coveredHoldings: currentValue.covered, totalHoldings: currentValue.total,
      valueChange: baselineValue && baselineValue.covered === baselineValue.total && currentValue.covered === currentValue.total && currentValue.total > 0
        ? currentValue.value - baselineValue.value : null },
    holdingMoves: baseline ? moves(current.quotes, baseline.quotes) : [],
    marketMoves: baseline ? moves(current.market, baseline.market) : [],
    marketQuotes: current.market,
    limitations: [
      ...(!baseline ? ['No saved snapshot exists before this week. Weekly price changes are unavailable.'] : []),
      ...(currentValue.covered < currentValue.total ? ['Some holdings have no valid cached price. Portfolio value covers priced holdings only.'] : []),
      'Portfolio value changes include additions and removals and are not investment returns.',
      'Market coverage is limited to saved index quotes, not the whole market. Quote timestamps may differ.',
      'Activity tracking starts when this feature is enabled. Earlier changes cannot be reconstructed.',
    ],
  };
}
export type WeeklyFacts = ReturnType<typeof weeklyFacts>;
export const WEEKLY_SUMMARY_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'google/gemma-3-12b-it',
] as const;
export type ModelAttemptResult =
  | { ok: true; text: string }
  | { ok: false; status?: number; details?: string; retryable: boolean };
export async function generateWithModelFallback(
  attempt: (model: string) => Promise<ModelAttemptResult>,
  models: readonly string[] = WEEKLY_SUMMARY_MODELS,
): Promise<{ ok: true; model: string; text: string } | { ok: false; status?: number; details?: string; retryable: boolean }> {
  let lastFailure: { ok: false; status?: number; details?: string; retryable: boolean } = { ok: false, retryable: true };
  for (const model of models) {
    const result = await attempt(model);
    if ('text' in result) return { ok: true, model, text: result.text };
    lastFailure = result;
    if (!result.retryable) break;
  }
  return lastFailure;
}
