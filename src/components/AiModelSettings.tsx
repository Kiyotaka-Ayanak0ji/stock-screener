import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Cpu, Loader2, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/hooks/useSubscription';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { hasWeeklySummaryAccess } from '../../supabase/functions/_shared/weeklyPortfolio';
import { MODEL_EFFORTS, type ModelEffort, type ModelState } from '../../supabase/functions/_shared/aiModels';

interface ModelRow { id: string; label: string; custom: boolean }
interface ModelSettings { effort: ModelEffort; customModel: string | null; models: ModelRow[] }
interface ModelStatus extends ModelSettings { statuses: { id: string; state: ModelState; responseMs: number | null }[]; working: number; total: number; checkedAt: string }

const EFFORT_HELP: Record<ModelEffort, string> = {
  low: 'Smaller models first, for the quickest replies.',
  medium: 'A mid-sized model first, balancing detail and speed.',
  high: 'The largest model first, for the most thorough replies.',
};
const STATE_TEXT: Record<ModelState, string> = {
  working: 'Working', busy: 'Busy', unavailable: 'Not responding', no_access: 'Access refused', timeout: 'Too slow to respond',
};

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('ai-model-settings', { body });
  if (error) {
    let message = 'Model settings are unavailable. Please try again later.';
    if (error instanceof FunctionsHttpError) {
      const detail = await error.context.json().catch(() => null);
      if (typeof detail?.error === 'string') message = detail.error;
    }
    throw new Error(message);
  }
  return data as T;
}

export default function AiModelSettings() {
  const { user } = useAuth();
  const { subscription, loading: subscriptionLoading } = useSubscription();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const eligible = hasWeeklySummaryAccess(subscription);
  const key = ['ai-model-settings', user?.id];
  const settings = useQuery({ queryKey: key, queryFn: () => call<ModelSettings>({ action: 'get' }), enabled: !!user && eligible, retry: false });
  const [customDraft, setCustomDraft] = useState('');
  const [formError, setFormError] = useState('');
  useEffect(() => { setCustomDraft(settings.data?.customModel ?? ''); }, [settings.data?.customModel]);

  const save = useMutation({
    mutationFn: (next: { effort: ModelEffort; customModel: string | null }) => call<ModelSettings>({ action: 'save', ...next }),
    onMutate: () => setFormError(''),
    onSuccess: data => { queryClient.setQueryData(key, data); toast.success('Model settings saved'); },
    // A failed save leaves the saved settings and the screen as they were.
    onError: (failure: Error) => { setFormError(failure.message); setCustomDraft(settings.data?.customModel ?? ''); },
  });
  const status = useMutation({ mutationFn: () => call<ModelStatus>({ action: 'status' }) });

  if (!user || subscriptionLoading) return null;
  const current = settings.data;
  const states = new Map(status.data?.statuses.map(s => [s.id, s]) ?? []);
  const draft = customDraft.trim();
  const busy = save.isPending;

  return (
    <Card className="border-border shadow-sm hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-foreground text-base">
          <div className="p-1.5 rounded-lg bg-primary/10"><Cpu className="h-4 w-4 text-primary" /></div>
          AI models
          <span className="ml-auto rounded-full border border-primary/40 px-2 py-0.5 text-[10px] font-medium text-primary">Pro</span>
        </CardTitle>
        <CardDescription className="text-xs">
          {eligible ? 'Choose which models prepare your weekly portfolio summary. If one is unavailable, the next in the list is used.' : 'Available on Pro and above. Choose which models prepare your weekly portfolio summary.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!eligible ? (
          <Button variant="outline" size="sm" className="w-full" onClick={() => navigate('/subscribe')}>View plans</Button>
        ) : settings.isLoading ? (
          <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading model settings.</p>
        ) : !current ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-muted-foreground">{settings.error?.message ?? 'Model settings are unavailable.'} Weekly summaries keep using the standard models.</p>
            <Button variant="outline" size="sm" onClick={() => void settings.refetch()}>Try again</Button>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <Label id="model-effort-label" className="text-sm font-medium">Effort</Label>
              <ToggleGroup type="single" variant="outline" size="sm" aria-labelledby="model-effort-label" className="justify-start" disabled={busy}
                value={current.effort}
                onValueChange={value => { if (value && value !== current.effort) save.mutate({ effort: value as ModelEffort, customModel: current.customModel }); }}>
                {MODEL_EFFORTS.map(level => <ToggleGroupItem key={level} value={level} className="capitalize px-4">{level}</ToggleGroupItem>)}
              </ToggleGroup>
              <p className="text-xs text-muted-foreground">{EFFORT_HELP[current.effort]}</p>
            </div>

            <form className="space-y-2" onSubmit={event => { event.preventDefault(); if (draft && draft !== current.customModel) save.mutate({ effort: current.effort, customModel: draft }); }}>
              <Label htmlFor="custom-model" className="text-sm font-medium">Custom model</Label>
              <div className="flex flex-wrap gap-2">
                <Input id="custom-model" className="flex-1 min-w-[12rem]" placeholder="provider/model-name" autoComplete="off" spellCheck={false} maxLength={120}
                  value={customDraft} onChange={event => setCustomDraft(event.target.value)} disabled={busy} />
                <Button type="submit" size="sm" className="h-10" disabled={busy || !draft || draft === current.customModel}>
                  {busy && <Loader2 className="animate-spin" aria-hidden="true" />}{current.customModel ? 'Replace' : 'Add'}
                </Button>
                {current.customModel && (
                  <Button type="button" variant="outline" size="sm" className="h-10" disabled={busy} onClick={() => save.mutate({ effort: current.effort, customModel: null })}>Remove</Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">Optional. Enter a model name from the NVIDIA NIM catalog. It is tried first, and the standard models stay as fallback.</p>
            </form>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground" aria-live="polite">
                  {status.data ? `${status.data.working} of ${status.data.total} models working` : 'Model status'}
                  {status.data && <span className="ml-2 text-xs font-normal text-muted-foreground">Checked {new Date(status.data.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                </p>
                <Button variant="outline" size="sm" disabled={status.isPending} onClick={() => status.mutate()}>
                  {status.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
                  {status.isPending ? 'Checking' : 'Check status'}
                </Button>
              </div>
              {status.error && <p role="alert" className="text-xs text-muted-foreground">{status.error.message} Your settings are unchanged.</p>}
              <div className="rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="h-9 w-10 text-xs">Order</TableHead>
                      <TableHead className="h-9 text-xs">Model</TableHead>
                      <TableHead className="h-9 text-xs text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {current.models.map((model, index) => {
                      const state = states.get(model.id);
                      return (
                        <TableRow key={model.id}>
                          <TableCell className="py-2 text-xs text-muted-foreground">{index + 1}</TableCell>
                          <TableCell className="py-2 text-xs">
                            <span className="text-foreground break-all">{model.label}</span>
                            {model.custom && <span className="ml-2 text-muted-foreground">Custom</span>}
                          </TableCell>
                          <TableCell className={`py-2 text-xs text-right whitespace-nowrap ${state?.state === 'working' ? 'text-primary' : state ? 'text-destructive' : 'text-muted-foreground'}`}>
                            {status.isPending ? 'Checking' : state ? STATE_TEXT[state.state] : 'Not checked'}
                            {state?.responseMs != null && !status.isPending && <span className="ml-1 text-muted-foreground">({(state.responseMs / 1000).toFixed(1)}s)</span>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
