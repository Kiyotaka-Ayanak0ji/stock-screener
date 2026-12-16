import { useCallback, useEffect, useRef, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/hooks/useSubscription';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { hasWeeklySummaryAccess, portfolioInsights, type WeeklyFacts } from '../../supabase/functions/_shared/weeklyPortfolio';
import { modelLabel } from '../../supabase/functions/_shared/aiModels';

interface WeeklyReport { text: string; generatedAt: string; facts: WeeklyFacts; model?: string; fallbackFrom?: string }
interface SummaryResponse { week: string; status: 'empty' | 'processing' | 'completed' | 'unknown' | 'failed'; retryable?: boolean; facts?: WeeklyFacts; report?: WeeklyReport; error?: string }

export default function WeeklyPortfolioSummary() {
  const { user } = useAuth();
  const { subscription, loading: subscriptionLoading } = useSubscription();
  const eligible = hasWeeklySummaryAccess(subscription);
  const [result, setResult] = useState<SummaryResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const inFlight = useRef(false);

  const load = useCallback(async (action: 'read' | 'generate') => {
    if (!user || !eligible || inFlight.current) return;
    inFlight.current = true;
    const id = ++requestId.current;
    setBusy(true); setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke<SummaryResponse>('weekly-portfolio-summary', { body: { action } });
      if (requestError) {
        let message = 'Weekly summaries are unavailable. Please try again later.';
        if (requestError instanceof FunctionsHttpError) {
          const body = await requestError.context.json().catch(() => null);
          if (typeof body?.error === 'string') message = body.error;
        }
        throw new Error(message);
      }
      if (id === requestId.current) {
        setResult(data);
        if (data?.error) setError(data.error);
      }
    } catch (failure) {
      if (id === requestId.current) setError(failure instanceof Error ? failure.message : 'Weekly summaries are unavailable.');
    } finally {
      if (id === requestId.current) { setBusy(false); inFlight.current = false; }
    }
  }, [user?.id, eligible]);

  useEffect(() => {
    requestId.current++;
    inFlight.current = false;
    setResult(null); setError(''); setBusy(false);
    if (!subscriptionLoading && eligible) void load('read');
    return () => { requestId.current++; inFlight.current = false; };
  }, [load, subscriptionLoading, eligible]);

  if (!user || subscriptionLoading || !eligible) return null;
  const facts = result?.report?.facts ?? result?.facts;
  const retryable = !!result?.retryable || result?.status === 'failed';
  const processing = result?.status === 'processing' && !retryable;
  const unknown = result?.status === 'unknown' && !retryable;
  const date = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  const insights = result?.report ? portfolioInsights(result.report.facts) : [];
  const totalEvents = facts ? facts.activity.added + facts.activity.removed + facts.activity.changed : 0;

  return (
    <section aria-labelledby="weekly-summary-heading" className="container mx-auto px-2 sm:px-4 pt-4">
      <div className="border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="weekly-summary-heading" className="text-base font-semibold text-foreground">Weekly portfolio summary</h2>
            <p className="text-xs text-muted-foreground mt-1">
              {result?.week ? `Week of ${date(result.week + 'T00:00:00+05:30')}` : 'What changed in the portfolio and the market this week, explained on request'}
              {result?.report && ` · Prepared ${date(result.report.generatedAt)}`}
            </p>
          </div>
          {!result?.report && (
            <Button variant="outline" size="sm" disabled={busy || unknown} onClick={() => void load(processing || !result ? 'read' : 'generate')}>
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : processing || !result ? <RefreshCw aria-hidden="true" /> : null}
              {busy ? 'Preparing summary' : processing ? 'Check summary' : !result || retryable ? 'Try again' : 'Generate summary'}
            </Button>
          )}
        </div>
        {error && <p role="alert" className={`mt-3 text-sm ${result ? 'text-muted-foreground' : 'text-destructive'}`}>{error}</p>}
        {result?.report ? (
          <div className="mt-3 grid gap-5 lg:grid-cols-2">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">AI summary</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground">{result.report.text}</p>
            </div>
            {insights.length > 0 && (
              <div data-testid="portfolio-insights">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Portfolio insights</h3>
                <ul className="mt-2 space-y-2.5">
                  {insights.map(item => (
                    <li key={item.id} className="border-l-2 border-primary/40 pl-3">
                      <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                      <p className="text-sm text-foreground">{item.statement}</p>
                      <p className="text-xs text-muted-foreground"><span className="font-medium">Evidence:</span> {item.evidence}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-2.5 text-xs text-muted-foreground">Calculated from recorded figures. Not buy or sell advice.</p>
              </div>
            )}
          </div>
        ) : !error && (
          <p className="mt-3 text-sm text-muted-foreground">{busy ? 'Loading saved activity.' : processing ? 'Your summary is being prepared.' : 'No summary has been prepared this week.'}</p>
        )}
        {facts && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-muted-foreground">
              {totalEvents} recorded changes · {facts.portfolio.coveredHoldings} of {facts.portfolio.totalHoldings} holdings priced
              {facts.baselineAsOf && ` · Compared with ${date(facts.baselineAsOf)}`}
            </p>
            {!facts.baselineAsOf && <p className="text-xs text-muted-foreground">Weekly price comparisons will be available after a baseline has been saved.</p>}
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer w-fit">Sources and coverage</summary>
              <ul className="mt-2 space-y-1 list-disc pl-4">
                <li>Recorded portfolio changes and saved stock and index prices, as of {date(facts.asOf)}.</li>
                <li>Insights are calculated by the app from those figures. Only the summary text is written by an AI model.</li>
                {facts.limitations.map(note => <li key={note}>{note}</li>)}
                <li>
                  {result?.report?.model ? `Prepared with ${modelLabel(result.report.model)} through NVIDIA NIM.` : 'Prepared with an open-source model through NVIDIA NIM.'}
                  {result?.report?.fallbackFrom && ` ${modelLabel(result.report.fallbackFrom)} was unavailable, so the next model was used.`}
                  {' '}This summary is not investment advice.
                </li>
              </ul>
            </details>
          </div>
        )}
      </div>
    </section>
  );
}
