import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { hasWeeklySummaryAccess } from '../_shared/weeklyPortfolio.ts';
import { MODEL_EFFORTS, isValidModelId, modelLabel, modelOrder, modelStateFromStatus, parseEffort, type ModelState } from '../_shared/aiModels.ts';

const GATEWAY = 'https://connector-gateway.lovable.dev/udc_nvidia_nim/v1';
const inputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }).strict(),
  z.object({ action: z.literal('status') }).strict(),
  z.object({ action: z.literal('save'), effort: z.enum(MODEL_EFFORTS), customModel: z.string().trim().max(120).nullable() }).strict(),
]);
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const settings = (effort: unknown, customModel: unknown) => {
  const custom = isValidModelId(customModel) ? customModel : null;
  return { effort: parseEffort(effort), customModel: custom, models: modelOrder(effort, custom).map(id => ({ id, label: modelLabel(id), custom: id === custom })) };
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'Model settings are not configured yet.' }, 503);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return json({ error: 'Sign in to manage model settings.' }, 401);
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) return json({ error: 'Please sign in again.' }, 401);
    const userId = auth.user.id;
    const parsed = inputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Choose an effort level of low, medium or high, and a model name of up to 120 characters.' }, 400);
    const { data: sub, error: subError } = await db.from('user_subscriptions').select('plan, status, subscription_ends_at').eq('user_id', userId).maybeSingle();
    if (subError) throw subError;
    if (!hasWeeklySummaryAccess(sub)) return json({ error: 'Model settings require an active Pro, Premium, or Premium Plus subscription.' }, 403);

    const gatewayKey = Deno.env.get('LOVABLE_API_KEY'), nimKey = Deno.env.get('UDC_NVIDIA_NIM_API_KEY');
    const headers = { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': nimKey ?? '', 'Content-Type': 'application/json' };
    const input = parsed.data;

    if (input.action === 'save') {
      const custom = input.customModel || null;
      if (custom) {
        if (!isValidModelId(custom)) return json({ error: 'Enter the model as provider/model-name, for example meta/llama-3.1-8b-instruct.' }, 400);
        if (!gatewayKey || !nimKey) return json({ error: 'The AI service is not connected, so the model could not be checked. Your settings are unchanged.' }, 503);
        // A custom model must exist in the catalog before it is saved.
        let catalog: Response;
        try { catalog = await fetch(`${GATEWAY}/models`, { headers, signal: AbortSignal.timeout(15_000) }); }
        catch { return json({ error: 'The model list could not be reached, so the model was not checked. Your settings are unchanged. Please try again.' }, 503); }
        if (!catalog.ok) { await catalog.body?.cancel(); return json({ error: 'The model list is unavailable right now. Your settings are unchanged. Please try again.' }, 503); }
        const listed = (await catalog.json().catch(() => null))?.data;
        if (!Array.isArray(listed)) return json({ error: 'The model list is unavailable right now. Your settings are unchanged. Please try again.' }, 503);
        if (!listed.some((m: { id?: unknown }) => m?.id === custom)) return json({ error: 'This model is not in the NVIDIA NIM catalog. Check the name and try again.' }, 400);
      }
      const { error: saveError } = await db.from('ai_model_preferences').upsert({ user_id: userId, effort: input.effort, custom_model: custom, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (saveError) throw saveError;
      return json(settings(input.effort, custom));
    }

    const { data: saved, error: readError } = await db.from('ai_model_preferences').select('effort, custom_model').eq('user_id', userId).maybeSingle();
    if (readError) throw readError;
    const current = settings(saved?.effort, saved?.custom_model);
    if (input.action === 'get') return json(current);

    // Status: ask each model for a one-token reply. A model that is down never fails the whole check.
    const probe = async (id: string): Promise<{ id: string; state: ModelState; responseMs: number | null }> => {
      if (!gatewayKey || !nimKey) return { id, state: 'no_access', responseMs: null };
      const started = Date.now();
      try {
        const response = await fetch(`${GATEWAY}/chat/completions`, {
          method: 'POST', headers, signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({ model: id, max_tokens: 1, messages: [{ role: 'user', content: 'Reply with OK.' }] }),
        });
        await response.body?.cancel();
        if (!response.ok) console.error('Model status check failed', id, response.status);
        return { id, state: modelStateFromStatus(response.status), responseMs: response.ok ? Date.now() - started : null };
      } catch (err) {
        return { id, state: err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'unavailable', responseMs: null };
      }
    };
    const results = await Promise.all(current.models.map(m => probe(m.id)));
    return json({ ...current, statuses: results, working: results.filter(r => r.state === 'working').length, total: results.length, checkedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Model settings failed', error instanceof Error ? error.message : 'Storage error');
    return json({ error: 'Model settings are unavailable. Please try again later.' }, 503);
  }
});
