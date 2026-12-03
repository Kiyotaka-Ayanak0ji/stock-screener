import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ExternalLink, Loader2, RefreshCw, Star, AlertCircle } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useFavourites } from "@/contexts/FavouritesContext";
import { useStocks } from "@/contexts/StockContext";
import { supabase } from "@/integrations/supabase/client";
import { fetchLivePrices } from "@/lib/growwApi";
import { getStockUrl } from "@/lib/stockData";

interface Quote {
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
}

const AUTO_REFRESH_MS = 5000;

const fmt = (n: number) =>
  n > 0 ? n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";

const Favourites = () => {
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();
  const { favourites, loading, error, removeFavourite, pendingTickers, refresh } = useFavourites();
  const { stocks } = useStocks();
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [flashes, setFlashes] = useState<Record<string, "up" | "down">>({});
  const [pricesLoading, setPricesLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth", { replace: true });
  }, [authLoading, user, navigate]);

  const symbols = useMemo(
    () => favourites.map(f => ({
      ticker: f.ticker,
      exchange: (f.exchange === "BSE" ? "BSE" : "NSE") as "NSE" | "BSE",
      yahooSymbol: f.yahoo_symbol ?? undefined,
    })),
    [favourites],
  );

  // Seed quotes immediately from in-memory StockContext and cached_stock_prices
  useEffect(() => {
    if (favourites.length === 0) {
      setQuotes({});
      return;
    }

    const byTicker = new Map(stocks.map((s) => [s.ticker, s]));
    setQuotes((prev) => {
      const next = { ...prev };
      for (const f of favourites) {
        if (next[f.ticker]?.price > 0) continue;
        const mem = byTicker.get(f.ticker);
        if (mem && mem.price > 0) {
          next[f.ticker] = {
            price: mem.price,
            previousClose: mem.previousClose > 0 ? mem.previousClose : mem.price,
            change: mem.change,
            changePercent: mem.changePercent,
          };
        }
      }
      return next;
    });

    let cancelled = false;
    const tickers = favourites.map((f) => f.ticker);
    supabase
      .from("cached_stock_prices")
      .select("ticker, price, previous_close, change, change_percent")
      .in("ticker", tickers)
      .then(({ data }) => {
        if (cancelled || !data || data.length === 0) return;
        setQuotes((prev) => {
          const next = { ...prev };
          for (const row of data) {
            const price = Number(row.price);
            if (!Number.isFinite(price) || price <= 0) continue;
            if (next[row.ticker]?.price > 0) continue;
            const previousClose = Number(row.previous_close) > 0 ? Number(row.previous_close) : price;
            const change = Number.isFinite(Number(row.change)) ? Number(row.change) : price - previousClose;
            const changePercent = Number.isFinite(Number(row.change_percent))
              ? Number(row.change_percent)
              : previousClose > 0 ? (change / previousClose) * 100 : 0;
            next[row.ticker] = { price, previousClose, change, changePercent };
          }
          return next;
        });
      });

    return () => { cancelled = true; };
  }, [favourites, stocks]);

  const loadPrices = useCallback(async (showSpinner = false) => {
    if (symbols.length === 0) { setQuotes({}); return; }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (showSpinner) setPricesLoading(true);
    try {
      const data = await fetchLivePrices(symbols);
      if (!data || Object.keys(data).length === 0) return;

      const nextFlashes: Record<string, "up" | "down"> = {};
      setQuotes((prev) => {
        const next: Record<string, Quote> = { ...prev };
        for (const s of symbols) {
          const q = data[`${s.exchange}_${s.ticker}`] ?? data[s.ticker];
          if (!q || typeof q.ltp !== "number" || !Number.isFinite(q.ltp) || q.ltp <= 0) continue;
          const existing = prev[s.ticker];
          const price = q.ltp;
          const previousClose =
            q.close && q.close > 0
              ? q.close
              : existing && existing.previousClose > 0
              ? existing.previousClose
              : price;
          const change = Math.round((price - previousClose) * 100) / 100;
          const changePercent = previousClose > 0 ? Math.round((change / previousClose) * 10000) / 100 : 0;

          if (existing && existing.price > 0 && price !== existing.price) {
            nextFlashes[s.ticker] = price > existing.price ? "up" : "down";
          }
          next[s.ticker] = { price, previousClose, change, changePercent };
        }
        return next;
      });

      setLastUpdated(new Date());
      if (Object.keys(nextFlashes).length > 0) {
        setFlashes(nextFlashes);
        window.setTimeout(() => setFlashes({}), 700);
      }
    } finally {
      inFlightRef.current = false;
      if (showSpinner) setPricesLoading(false);
    }
  }, [symbols]);

  // Initial fetch + 5-second auto-refresh while the tab is visible
  useEffect(() => {
    if (symbols.length === 0) return;
    void loadPrices(true);

    const tick = () => {
      if (document.visibilityState === "visible") {
        void loadPrices(false);
      }
    };
    const interval = window.setInterval(tick, AUTO_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadPrices(false);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [symbols, loadPrices]);

  return (
    <div className="min-h-screen bg-background pb-bottom-nav">
      <Header />
      <main className="container mx-auto px-3 sm:px-4 py-5 sm:py-8 max-w-3xl">
        <div className="flex items-center justify-between gap-2 mb-5">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="icon" aria-label="Back to dashboard" onClick={() => navigate("/dashboard")}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                Favourites
              </h1>
              <p className="text-xs text-muted-foreground">
                {favourites.length} saved {favourites.length === 1 ? "stock" : "stocks"}
                {lastUpdated && ` · Updated ${lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 text-xs"
            onClick={() => { void refresh(); void loadPrices(true); }}
            disabled={pricesLoading || loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${pricesLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {loading ? (
          <div className="space-y-2" aria-busy="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 rounded-lg border border-border bg-card animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-6 text-center">
            <AlertCircle className="h-5 w-5 text-destructive mx-auto" />
            <p className="mt-2 text-sm font-medium">Couldn't load your favourites</p>
            <p className="text-xs text-muted-foreground mt-1">{error}</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => void refresh()}>Try again</Button>
          </div>
        ) : favourites.length === 0 ? (
          <div className="rounded-lg border border-border bg-card py-16 text-center">
            <Star className="h-6 w-6 text-muted-foreground mx-auto" />
            <p className="mt-3 text-sm font-medium">No favourites yet</p>
            <p className="text-xs text-muted-foreground mt-1">
              Tap the star on any stock in your watchlist to save it here.
            </p>
            <Button size="sm" className="mt-4" onClick={() => navigate("/dashboard")}>Go to dashboard</Button>
          </div>
        ) : (
          <ul className="rounded-lg border border-border bg-card overflow-hidden divide-y divide-border">
            {favourites.map((f) => {
              const q = quotes[f.ticker];
              const up = (q?.change ?? 0) > 0;
              const down = (q?.change ?? 0) < 0;
              const flash = flashes[f.ticker];
              const busy = pendingTickers.has(f.ticker);
              return (
                <li
                  key={f.ticker}
                  className={`flex items-center gap-3 px-3 sm:px-4 py-3 transition-colors ${
                    flash === "up" ? "bg-gain/10" : flash === "down" ? "bg-loss/10" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-sm">{f.ticker}</span>
                      <span className="text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                        {f.is_index ? "INDEX" : f.exchange}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{f.name || "—"}</p>
                  </div>

                  <div className="text-right shrink-0">
                    {pricesLoading && !q ? (
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-auto" />
                    ) : (
                      <>
                        <p className="text-sm font-semibold tabular-nums">₹{fmt(q?.price ?? 0)}</p>
                        <p className={`text-xs tabular-nums ${up ? "text-gain" : down ? "text-loss" : "text-muted-foreground"}`}>
                          {q ? `${up ? "+" : ""}${q.changePercent.toFixed(2)}%` : "—"}
                        </p>
                      </>
                    )}
                  </div>

                  <a
                    href={getStockUrl(f.ticker, f.exchange, f.screener_code ?? undefined)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-primary transition-colors shrink-0"
                    aria-label={`Open ${f.ticker} on Screener.in`}
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>

                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 shrink-0"
                    disabled={busy}
                    aria-label={`Remove ${f.ticker} from favourites`}
                    onClick={() => void removeFavourite(f.ticker)}
                  >
                    {busy
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Star className="h-4 w-4 text-amber-500 fill-amber-500" />}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </main>
      <BottomNav />
    </div>
  );
};

export default Favourites;
