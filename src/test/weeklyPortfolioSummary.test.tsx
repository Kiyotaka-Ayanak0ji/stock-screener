import { describe, expect, it, vi, beforeEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { generateWithModelFallback, hasWeeklySummaryAccess, summaryWeek, WEEKLY_SUMMARY_MODELS, weeklyFacts, type PortfolioSnapshot } from '../../supabase/functions/_shared/weeklyPortfolio';
import { encryptSummary, decryptSummary } from '../../supabase/functions/_shared/summaryEncryption';
import WeeklyPortfolioSummary from '../components/WeeklyPortfolioSummary';
const mocks = vi.hoisted(() => ({ subscription: { plan: 'pro_monthly', status: 'active' } as { plan: string; status: string }, invoke: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ subscription: mocks.subscription, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.subscription = { plan: 'pro_monthly', status: 'active' }; });
const quote = (price: number, exchange = 'NSE') => ({ ticker: 'RELIANCE', exchange, price, updatedAt: '2026-12-04T10:00:00Z' });
const snapshot = (price: number): PortfolioSnapshot => ({ asOf: '2026-12-06T02:00:00Z', holdings: [{ id: 'h1', ticker: 'RELIANCE', exchange: 'NSE', quantity: 2, buyPrice: 90 }], quotes: [quote(price)], market: [{ ...quote(price), ticker: 'NIFTY_50_INDEX' }] });
describe('weekly summary eligibility', () => {
  it.each(['monthly', 'pro_monthly', 'pro_yearly', 'premium_monthly', 'premium_yearly', 'premium_plus_monthly', 'premium_plus_yearly', 'lifetime'])('allows active %s accounts', plan => { expect(hasWeeklySummaryAccess({ plan, status: 'active' })).toBe(true); });
  it('rejects Free accounts', () => { expect(hasWeeklySummaryAccess({ plan: 'free', status: 'active' })).toBe(false); });
  it('does not turn a free trial into a paid Pro entitlement', () => { expect(hasWeeklySummaryAccess({ plan: 'pro_monthly', status: 'trial' })).toBe(false); });
  it('rejects expired paid accounts', () => { expect(hasWeeklySummaryAccess({ plan: 'pro_yearly', status: 'active', subscription_ends_at: '2026-12-01' }, Date.parse('2026-12-06'))).toBe(false); });
  it('rejects signed-out and cancelled accounts', () => { expect(hasWeeklySummaryAccess(null)).toBe(false); expect(hasWeeklySummaryAccess({ plan: 'pro_monthly', status: 'cancelled' })).toBe(false); });
});
describe('saved weekly facts', () => {
  it('starts weeks on Monday in Indian market time', () => { expect(summaryWeek(new Date('2026-12-06T20:00:00Z'))).toEqual({ day: '2026-12-07', key: '2026-12-07', start: '2026-12-06T18:30:00.000Z' }); });
  it('calculates weekly movement from two saved prices', () => { const facts = weeklyFacts(snapshot(110), snapshot(100), []); expect(facts.holdingMoves[0].percent).toBeCloseTo(10); expect(facts.marketMoves[0].percent).toBeCloseTo(10); expect(facts.portfolio.valueChange).toBe(20); });
  it('does not invent weekly changes without historical snapshots', () => { const facts = weeklyFacts(snapshot(110), null, []); expect(facts.portfolio.valueChange).toBeNull(); expect(facts.marketMoves).toEqual([]); expect(facts.holdingMoves).toEqual([]); });
  it('keeps exchange-specific prices distinct', () => { const current = snapshot(100); current.quotes = [quote(999, 'BSE')]; const facts = weeklyFacts(current, snapshot(90), []); expect(facts.portfolio.coveredHoldings).toBe(0); expect(facts.portfolio.valueChange).toBeNull(); expect(facts.holdingMoves).toEqual([]); });
  it('counts additions, removals, and edits from saved activity', () => { expect(weeklyFacts(snapshot(100), null, ['INSERT', 'DELETE', 'UPDATE', 'INSERT'].map(operation => ({ operation, occurred_at: '2026-12-01' }))).activity).toEqual({ added: 2, removed: 1, changed: 1 }); });
});
describe('private report storage', () => {
  it('encrypts financial content and refuses another account’s decryption', async () => {
    vi.stubGlobal('crypto', webcrypto);
    const encrypted = await encryptSummary({ privateNote: 'RELIANCE 2400' }, 'test-only-key-not-a-credential', 'user-1');
    expect(encrypted).not.toContain('RELIANCE');
    expect(await decryptSummary(encrypted, 'test-only-key-not-a-credential', 'user-1')).toEqual({ privateNote: 'RELIANCE 2400' });
    await expect(decryptSummary(encrypted, 'test-only-key-not-a-credential', 'user-2')).rejects.toThrow();
    vi.unstubAllGlobals();
  });
});
describe('dashboard summary', () => {
  it('loads a saved report without starting another model call', async () => {
    mocks.invoke.mockResolvedValue({ data: { week: '2026-11-30', status: 'completed', report: { text: 'Two holdings were added this week.', generatedAt: '2026-12-06T02:00:00Z', facts: weeklyFacts(snapshot(110), snapshot(100), []) } }, error: null });
    render(<WeeklyPortfolioSummary />);
    await screen.findByText('Two holdings were added this week.');
    expect(screen.getByRole('heading', { name: 'Portfolio insights' })).toBeInTheDocument();
    expect(screen.getByText('RELIANCE had the largest recorded effect on value this week: +₹20.')).toBeInTheDocument();
    expect(screen.getByText('Calculated from recorded figures. Not buy or sell advice.')).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledWith('weekly-portfolio-summary', { body: { action: 'read' } });
  });
  it('generates only after a user action and displays the returned summary', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { week: '2026-11-30', status: 'empty', facts: weeklyFacts(snapshot(110), null, []) }, error: null }).mockResolvedValueOnce({ data: { week: '2026-11-30', status: 'completed', report: { text: 'No historical comparison is available.', generatedAt: '2026-12-06T02:00:00Z', facts: weeklyFacts(snapshot(110), null, []) } }, error: null });
    render(<WeeklyPortfolioSummary />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Generate summary' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Generate summary' }));
    await screen.findByText('No historical comparison is available.');
    expect(mocks.invoke).toHaveBeenLastCalledWith('weekly-portfolio-summary', { body: { action: 'generate' } });
  });
  it('does not call the service for Free or trial accounts', () => {
    mocks.subscription = { plan: 'free', status: 'trial' };
    const { container } = render(<WeeklyPortfolioSummary />);
    expect(container.childElementCount).toBe(0);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});
describe('NVIDIA model selection and fallback', () => {
  it('uses nemotron-3-ultra-550b-a55b first and falls back to other models on retryable failures', async () => {
    expect(WEEKLY_SUMMARY_MODELS[0]).toBe('nvidia/nemotron-3-ultra-550b-a55b');
    expect(WEEKLY_SUMMARY_MODELS.length).toBeGreaterThan(1);
    const tried: string[] = [];
    const result = await generateWithModelFallback(async (model) => {
      tried.push(model);
      if (tried.length === 1) return { ok: false, status: 503, retryable: true };
      return { ok: true, text: 'Fallback summary' };
    });
    expect(tried).toEqual([WEEKLY_SUMMARY_MODELS[0], WEEKLY_SUMMARY_MODELS[1]]);
    expect(result).toEqual({ ok: true, model: WEEKLY_SUMMARY_MODELS[1], text: 'Fallback summary', attempts: [expect.objectContaining({ model: WEEKLY_SUMMARY_MODELS[0] })] });
  });
  it('stops immediately on auth or billing errors without trying fallback models', async () => {
    const tried: string[] = [];
    const result = await generateWithModelFallback(async (model) => {
      tried.push(model);
      return { ok: false, status: 401, retryable: false };
    });
    expect(tried).toEqual([WEEKLY_SUMMARY_MODELS[0]]);
    expect(result).toEqual({ ok: false, status: 401, retryable: false, attempts: [{ model: WEEKLY_SUMMARY_MODELS[0], status: 401 }] });
  });
});
