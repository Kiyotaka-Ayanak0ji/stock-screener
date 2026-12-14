import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import AiModelSettings from '../components/AiModelSettings';
import WeeklyPortfolioSummary from '../components/WeeklyPortfolioSummary';
import { EFFORT_MODEL_ORDER, generationFailureMessage, isValidModelId, modelOrder } from '../../supabase/functions/_shared/aiModels';
import { generateWithModelFallback } from '../../supabase/functions/_shared/weeklyPortfolio';

const mocks = vi.hoisted(() => ({ subscription: { plan: 'pro_monthly', status: 'active' }, invoke: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ subscription: mocks.subscription, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.subscription = { plan: 'pro_monthly', status: 'active' }; });

const ULTRA = 'nvidia/nemotron-3-ultra-550b-a55b', LIGHTNING = 'nvidia/nemotron-3.5-lightning-30b-a3b';
const rows = (ids: string[], custom?: string) => ids.map(id => ({ id, label: id, custom: id === custom }));
const renderSettings = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><AiModelSettings /></MemoryRouter></QueryClientProvider>);

describe('model order by effort', () => {
  it('starts high effort with the largest model and low effort with the smallest', () => {
    expect(modelOrder('high')[0]).toBe(ULTRA);
    expect(modelOrder('low')[0]).toBe(LIGHTNING);
    expect(modelOrder('medium')[0]).toBe('nvidia/nemotron-3.5-super-vl-120b-a12b');
  });
  it('keeps every standard model as fallback at each effort level', () => {
    for (const effort of ['low', 'medium', 'high'] as const) expect([...EFFORT_MODEL_ORDER[effort]].sort()).toEqual([...EFFORT_MODEL_ORDER.high].sort());
  });
  it('uses high effort when no valid level is saved', () => { expect(modelOrder(undefined)).toEqual(modelOrder('high')); expect(modelOrder('extreme')).toEqual(modelOrder('high')); });
  it('tries a custom model first and keeps the standard models after it', () => {
    expect(modelOrder('low', 'meta/llama-3.1-8b-instruct')).toEqual(['meta/llama-3.1-8b-instruct', ...EFFORT_MODEL_ORDER.low]);
    expect(modelOrder('low', ULTRA)).toEqual([ULTRA, ...EFFORT_MODEL_ORDER.low.filter(id => id !== ULTRA)]);
  });
  it('ignores a custom model that is not a plain provider/model name', () => {
    for (const bad of ['', 'llama', 'a/b/c', 'meta/llama 3', 'https://x.y/z', '../models', null]) {
      expect(isValidModelId(bad)).toBe(false);
      expect(modelOrder('high', bad)).toEqual([...EFFORT_MODEL_ORDER.high]);
    }
  });
});

describe('a model that is down', () => {
  it('moves to the next model and records which one failed', async () => {
    const result = await generateWithModelFallback(async model => model === ULTRA ? { ok: false, status: 503, retryable: true } : { ok: true, text: 'Summary' }, modelOrder('high'));
    expect(result).toEqual({ ok: true, model: modelOrder('high')[1], text: 'Summary', attempts: [{ model: ULTRA, status: 503 }] });
  });
  it('treats a crash inside one model as a failed attempt, not a failed run', async () => {
    const result = await generateWithModelFallback(async model => { if (model === ULTRA) throw new Error('socket closed'); return { ok: true, text: 'Summary' }; }, modelOrder('high'));
    expect(result.ok).toBe(true);
  });
  it('reports every attempt when all models fail, with a plain message', async () => {
    const result = await generateWithModelFallback(async () => ({ ok: false, status: 429, retryable: true }), modelOrder('low'));
    expect(result.ok).toBe(false);
    expect(result.attempts.map(a => a.model)).toEqual(modelOrder('low'));
    expect(generationFailureMessage(result.attempts)).toMatch(/busy right now\. Your saved data is unchanged/);
  });
  it('keeps the dashboard usable and offers another try when no model responds', async () => {
    mocks.invoke.mockResolvedValue({ data: { week: '2026-12-14', status: 'failed', error: 'None of the AI models responded. Your saved data is unchanged. Please try again later.' }, error: null });
    render(<WeeklyPortfolioSummary />);
    expect(await screen.findByRole('alert')).toHaveTextContent('None of the AI models responded');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.invoke).toHaveBeenLastCalledWith('weekly-portfolio-summary', { body: { action: 'generate' } });
  });
});

describe('model preferences', () => {
  it('shows how many models are working after a status check', async () => {
    const order = modelOrder('high');
    mocks.invoke.mockImplementation(async (_name: string, { body }: { body: { action: string } }) => body.action === 'get'
      ? { data: { effort: 'high', customModel: null, models: rows(order) }, error: null }
      : { data: { effort: 'high', customModel: null, models: rows(order), statuses: order.map((id, i) => ({ id, state: i === 0 ? 'unavailable' : 'working', responseMs: i === 0 ? null : 800 })), working: 3, total: 4, checkedAt: '2026-12-14T18:10:00Z' }, error: null });
    renderSettings();
    fireEvent.click(await screen.findByRole('button', { name: 'Check status' }));
    expect(await screen.findByText('3 of 4 models working')).toBeInTheDocument();
    expect(screen.getByText('Not responding')).toBeInTheDocument();
    expect(screen.getAllByText('Working')).toHaveLength(3);
  });
  it('saves the chosen effort and shows the new order', async () => {
    mocks.invoke.mockImplementation(async (_name: string, { body }: { body: { action: string; effort?: string } }) => ({ data: { effort: body.effort ?? 'high', customModel: null, models: rows(modelOrder(body.effort ?? 'high')) }, error: null }));
    renderSettings();
    fireEvent.click(await screen.findByRole('radio', { name: 'low' }));
    expect(await screen.findByText('Smaller models first, for the quickest replies.')).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenLastCalledWith('ai-model-settings', { body: { action: 'save', effort: 'low', customModel: null } });
  });
  it('does not load settings for Free accounts', () => {
    mocks.subscription = { plan: 'free', status: 'trial' };
    renderSettings();
    expect(screen.getByRole('button', { name: 'View plans' })).toBeInTheDocument();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});
