import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { checkSummaryText, factsForModel, generateWithModelFallback, hasWeeklySummaryAccess, SUMMARY_SYSTEM_PROMPT, summaryWeek, weeklyFacts, type ModelAttemptResult, type PortfolioSnapshot } from '../_shared/weeklyPortfolio.ts';
import { generationFailureMessage, modelOrder } from '../_shared/aiModels.ts';
import { encryptSummary, decryptSummary } from '../_shared/summaryEncryption.ts';
import { nvidiaRoute } from '../_shared/nvidia.ts';
const inputSchema = z.object({ action: z.enum(['read', 'generate']) }).strict();
const snapshotSchema = z.object({
  asOf: z.string(),
  holdings: z.array(z.object({ id: z.string(), ticker: z.string(), exchange: z.string(), quantity: z.number(), buyPrice: z.number() })),
  quotes: z.array(z.object({ ticker: z.string(), exchange: z.string(), price: z.number().positive(), updatedAt: z.string() })),
  market: z.array(z.object({ ticker: z.string(), exchange: z.string(), price: z.number().positive(), updatedAt: z.string() })),
});
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), encryptionKey = Deno.env.get('PORTFOLIO_SUMMARY_ENCRYPTION_KEY');
  if (!url || !serviceKey || !encryptionKey) return json({ error: 'Weekly summaries are not configured yet.' }, 503);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let userId: string | undefined, claimedWeek: string | undefined;
  let providerStarted = false;
  try {
    const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return json({ error: 'Sign in to view your weekly summary.' }, 401);
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) return json({ error: 'Please sign in again.' }, 401);
    userId = auth.user.id;
    const parsed = inputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Choose read or generate.' }, 400);
    const { data: sub, error: subError } = await db.from('user_subscriptions').select('plan, status, subscription_ends_at').eq('user_id', userId).maybeSingle();
    if (subError) throw subError;
    if (!hasWeeklySummaryAccess(sub)) return json({ error: 'Weekly summaries require an active Pro, Premium, or Premium Plus subscription.' }, 403);
    const week = summaryWeek();
    const { data: existing, error: existingError } = await db.from('portfolio_weekly_summaries').select('status, encrypted_payload, created_at').eq('user_id', userId).eq('week_start', week.key).maybeSingle();
    if (existingError) throw existingError;
    const { data: holdings, error: holdingsError } = await db.from('portfolio_holdings').select('id, ticker, exchange, quantity, buy_price').eq('user_id', userId).limit(251);
    if (holdingsError) throw holdingsError;
    if ((holdings?.length ?? 0) > 250) return json({ error: 'Weekly summaries support up to 250 saved holdings.' }, 400);
    const held = holdings ?? [], tickers = [...new Set(held.map(h => h.ticker))];
    const [quoteResult, marketResult, baselineResult, eventResult] = await Promise.all([
      tickers.length ? db.from('cached_stock_prices').select('ticker, exchange, price, updated_at').in('ticker', tickers).limit(500) : Promise.resolve({ data: [], error: null }),
      db.from('cached_stock_prices').select('ticker, exchange, price, updated_at').or('ticker.ilike.%INDEX%,ticker.ilike.%NIFTY%,ticker.ilike.%SENSEX%').limit(30),
      db.from('portfolio_weekly_snapshots').select('encrypted_payload').eq('user_id', userId).lte('captured_at', week.start).gte('captured_at', new Date(Date.parse(week.start) - 8 * 86400000).toISOString()).order('captured_at', { ascending: false }).limit(1).maybeSingle(),
      db.from('portfolio_activity').select('operation, occurred_at').eq('user_id', userId).gte('occurred_at', week.start).order('occurred_at').limit(1001),
    ]);
    for (const result of [quoteResult, marketResult, baselineResult, eventResult]) if (result.error) throw result.error;
    if ((eventResult.data?.length ?? 0) > 1000) return json({ error: 'This week exceeds the summary activity limit.' }, 400);
    const quotes = (rows: { ticker: string; exchange: string; price: number | string; updated_at: string }[]) => rows.flatMap(row => {
      const price = Number(row.price);
      return Number.isFinite(price) && price > 0 ? [{ ticker: row.ticker, exchange: row.exchange, price, updatedAt: row.updated_at }] : [];
    });
    const pairs = new Set(held.map(h => `${h.exchange}_${h.ticker}`));
    const current: PortfolioSnapshot = {
      asOf: new Date().toISOString(), holdings: held.map(h => ({ id: h.id, ticker: h.ticker, exchange: h.exchange, quantity: Number(h.quantity), buyPrice: Number(h.buy_price) })),
      quotes: quotes(quoteResult.data ?? []).filter(q => pairs.has(`${q.exchange}_${q.ticker}`)), market: quotes(marketResult.data ?? []),
    };
    const { error: snapshotError } = await db.from('portfolio_weekly_snapshots').upsert({ user_id: userId, snapshot_day: week.day, captured_at: current.asOf, encrypted_payload: await encryptSummary(current, encryptionKey, userId) }, { onConflict: 'user_id,snapshot_day' });
    if (snapshotError) throw snapshotError;
    // A saved record that cannot be read (for example after the encryption key was replaced) is treated as absent, never guessed.
    const readSaved = async (payload: string): Promise<unknown> => {
      try { return await decryptSummary(payload, encryptionKey, userId!); }
      catch { console.error('A saved weekly record could not be read and was skipped'); return null; }
    };
    const baselineRecord = baselineResult.data ? snapshotSchema.safeParse(await readSaved(baselineResult.data.encrypted_payload)) : null;
    const baseline = baselineRecord?.success ? baselineRecord.data : null;
    const facts = weeklyFacts(current, baseline, eventResult.data ?? []);
    const savedReport = existing?.status === 'completed' && existing.encrypted_payload ? await readSaved(existing.encrypted_payload) : null;
    if (savedReport) return json({ week: week.key, status: 'completed', report: savedReport });
    // An attempt that never finished can be started again by the user after ten minutes. Nothing is retried automatically.
    const unfinished = !!existing && ['processing', 'unknown'].includes(existing.status);
    const stale = unfinished && Date.now() - Date.parse(existing!.created_at) > 10 * 60_000;
    if (unfinished && !(stale && parsed.data.action === 'generate')) {
      const note = stale ? 'The previous attempt did not finish. You can try again.'
        : existing!.status === 'unknown' ? 'The previous attempt could not be confirmed. You can try again in a few minutes.' : undefined;
      return json({ week: week.key, status: existing!.status, facts, retryable: stale, ...(note ? { error: note } : {}) });
    }
    if (parsed.data.action === 'read') return json({ week: week.key, status: 'empty', facts });
    if (!held.length && !current.market.length && !eventResult.data?.length) return json({ error: 'No saved portfolio activity or market quotes are available yet.' }, 422);
    const nvidia = nvidiaRoute(name => Deno.env.get(name));
    if (!nvidia) return json({ error: 'Connect NVIDIA NIM to generate weekly summaries.' }, 503);
    // A unique database claim allows only one caller to start a generation per week.
    const claim = existing
      ? await db.from('portfolio_weekly_summaries').update({ status: 'processing', created_at: current.asOf }).eq('user_id', userId).eq('week_start', week.key).eq('status', existing.status).eq('created_at', existing.created_at).select('user_id')
      : await db.from('portfolio_weekly_summaries').insert({ user_id: userId, week_start: week.key }).select('user_id');
    if (claim.error?.code === '23505' || (!claim.data?.length && !claim.error)) return json({ week: week.key, status: 'processing', facts });
    if (claim.error) throw claim.error;
    claimedWeek = week.key; providerStarted = true;
    const messages = [
      { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
      { role: 'user', content: `<saved_data>${JSON.stringify({ weekStarting: week.key, ...factsForModel(facts) }).replace(/</g, '\\u003c')}</saved_data>` },
    ];
    // Saved model settings decide the order. If they cannot be read, the standard order is used.
    const { data: modelSettings, error: settingsError } = await db.from('ai_model_preferences').select('effort, custom_model').eq('user_id', userId).maybeSingle();
    if (settingsError) console.error('Could not read model settings, using the standard order');
    const models = modelOrder(modelSettings?.effort, modelSettings?.custom_model);
    // The first choice gets the longest wait, because the largest models take longer to reply.
    const deadline = Date.now() + 135_000;
    const generated = await generateWithModelFallback(async (model): Promise<ModelAttemptResult> => {
      let response: Response;
      try {
        response = await fetch(`${nvidia.baseUrl}/chat/completions`, {
          method: 'POST', headers: { ...nvidia.headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, stream: true, max_tokens: 2048, temperature: 0.2, messages }),
          signal: AbortSignal.timeout(Math.max(5_000, Math.min(model === models[0] ? 70_000 : 40_000, deadline - Date.now()))),
        });
      } catch (err) {
        console.error('NVIDIA summary request failed', model, err instanceof Error ? err.message : 'Network error');
        return { ok: false, retryable: true };
      }
      if (!response.ok) {
        const details = await response.text();
        console.error('NVIDIA summary rejected', model, response.status, details.slice(0, 1000));
        const nonRetryable = response.status === 401 || response.status === 402;
        return { ok: false, status: response.status, details, retryable: !nonRetryable };
      }
      if (!response.body) return { ok: false, retryable: true };
      try {
        const reader = response.body.getReader(), decoder = new TextDecoder();
        let buffer = '', text = '', completed = false, refused = false;
        while (true) {
          const next = await reader.read();
          buffer += decoder.decode(next.value ?? new Uint8Array(), { stream: !next.done });
          const lines = buffer.split('\n'); buffer = next.done ? '' : lines.pop() ?? '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            if (raw === '[DONE]') { completed = true; continue; }
            if (!raw) continue;
            const chunk = JSON.parse(raw);
            if (chunk.error) throw new Error('NVIDIA stream failed');
            for (const choice of chunk.choices ?? []) {
              if (typeof choice.delta?.content === 'string') text += choice.delta.content;
              if (choice.delta?.refusal || choice.finish_reason === 'content_filter') refused = true;
              if (choice.finish_reason === 'stop') completed = true;
            }
          }
          if (next.done) break;
        }
        if (refused || !completed || !text.trim()) return { ok: false, retryable: true };
        // A reply that breaks the output rules is discarded and the next model is tried.
        const checked = checkSummaryText(text);
        if (!checked) { console.error('NVIDIA summary failed output checks', model); return { ok: false, retryable: true }; }
        return { ok: true, text: checked };
      } catch (err) {
        console.error('NVIDIA summary stream failed', model, err instanceof Error ? err.message : 'Stream error');
        return { ok: false, retryable: true };
      }
    }, models, () => Date.now() < deadline - 10_000);
    if (generated.ok === false) {
      // No model produced a summary. Nothing was saved, so the user can start again when they choose.
      const { error: markError } = await db.from('portfolio_weekly_summaries').update({ status: 'failed' }).eq('user_id', userId).eq('week_start', week.key);
      if (markError) console.error('Could not save summary failure status');
      else claimedWeek = undefined;
      return json({ week: week.key, status: 'failed', facts, error: generationFailureMessage(generated.attempts) });
    }
    const report = { text: generated.text, facts, generatedAt: new Date().toISOString(), model: generated.model, ...(generated.model !== models[0] ? { fallbackFrom: models[0] } : {}) };
    const { error: saveError } = await db.from('portfolio_weekly_summaries').update({ status: 'completed', encrypted_payload: await encryptSummary(report, encryptionKey, userId) }).eq('user_id', userId).eq('week_start', week.key);
    if (saveError) throw saveError;
    claimedWeek = undefined;
    return json({ week: week.key, status: 'completed', report });
  } catch (error) {
    if (userId && claimedWeek) {
      const { error: stateError } = await db.from('portfolio_weekly_summaries').update({ status: providerStarted ? 'unknown' : 'failed' }).eq('user_id', userId).eq('week_start', claimedWeek);
      if (stateError) console.error('Could not save interrupted summary status');
    }
    console.error('Weekly summary failed', error instanceof Error ? error.message : 'Storage error');
    return json({ error: providerStarted ? 'The summary could not be confirmed. You can try again in a few minutes.' : 'Weekly summaries are unavailable. Please try again later.' }, 503);
  }
});
