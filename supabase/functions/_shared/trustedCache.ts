type SymbolRequest = { ticker: string; exchange: string };
type CacheRow = Record<string, unknown>;

interface CacheDependencies {
  authorize: (request: Request) => Promise<boolean>;
  fetchQuotes: (symbols: SymbolRequest[]) => Promise<Record<string, CacheRow>>;
  readCache: (symbols: SymbolRequest[]) => Promise<CacheRow[]>;
  writeCache: (rows: CacheRow[]) => Promise<void>;
  /** Narrows the request to symbols this caller may refresh in the shared cache. */
  allowedSymbols?: (request: Request, symbols: SymbolRequest[]) => Promise<SymbolRequest[]>;
}

export function createTrustedCacheHandler(deps: CacheDependencies, headers: Record<string, string>) {
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...headers, "Content-Type": "application/json" },
  });
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers });
    if (!(await deps.authorize(req))) return respond({ error: "Unauthorized" }, 401);
    try {
      const body = await req.json();
      if (!Array.isArray(body?.rows) || body.rows.length === 0 || body.rows.length > 200) {
        return respond({ error: "Between 1 and 200 rows required" }, 400);
      }
      let symbols: SymbolRequest[] = [];
      for (const row of body.rows) {
        if (typeof row?.ticker !== "string" || !/^[A-Za-z0-9&_.-]{1,30}$/.test(row.ticker) ||
          !["NSE", "BSE"].includes(row.exchange)) return respond({ error: "Invalid symbol" }, 400);
        if (!symbols.some(s => s.ticker === row.ticker && s.exchange === row.exchange)) {
          // Deliberately discard every caller-supplied price and metadata field.
          symbols.push({ ticker: row.ticker, exchange: row.exchange });
        }
      }
      if (deps.allowedSymbols) symbols = await deps.allowedSymbols(req, symbols);
      if (symbols.length === 0) return respond({ ok: true, written: 0 });
      const [quotes, existing] = await Promise.all([deps.fetchQuotes(symbols), deps.readCache(symbols)]);
      const rows: CacheRow[] = [];
      const number = (value: unknown, fallback = 0) =>
        typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
      for (const symbol of symbols) {
        const quote = quotes[`${symbol.exchange}_${symbol.ticker}`];
        if (!quote || !number(quote.ltp)) continue;
        const old = existing.find(row => row.ticker === symbol.ticker && row.exchange === symbol.exchange);
        const price = number(quote.ltp);
        const previousClose = number(quote.close, number(old?.previous_close));
        const change = previousClose > 0 ? Math.round((price - previousClose) * 100) / 100 : 0;
        const rawCap = number(quote.marketCap);
        rows.push({
          ...symbol,
          name: typeof old?.name === "string" ? old.name : symbol.ticker,
          price, previous_close: previousClose, change,
          change_percent: previousClose > 0 ? Math.round(change / previousClose * 10000) / 100 : 0,
          high: number(quote.high, number(old?.high)), low: number(quote.low, number(old?.low)),
          open_price: number(quote.open, number(old?.open_price)),
          volume: Math.floor(number(quote.volume, number(old?.volume))),
          market_cap: rawCap > 0 ? Math.round(rawCap >= 1e7 ? rawCap / 1e7 : rawCap) : number(old?.market_cap),
          pe: number(quote.pe, number(old?.pe)), updated_at: new Date().toISOString(),
        });
      }
      if (rows.length > 0) await deps.writeCache(rows);
      return respond({ ok: true, written: rows.length });
    } catch {
      return respond({ error: "Failed to refresh cached prices" }, 502);
    }
  };
}