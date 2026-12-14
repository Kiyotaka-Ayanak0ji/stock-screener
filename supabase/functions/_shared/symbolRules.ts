// Rules for which stock symbols a caller may ask the server to look up.
// Pure functions only, so they can be tested without a backend.

export interface SymbolInput {
  ticker: string;
  exchange: "NSE" | "BSE";
  yahooSymbol?: string;
  isIndex?: boolean;
}

const SYMBOL_RE = /^\^?[A-Za-z0-9&][A-Za-z0-9&_.\-=]{0,39}$/;
const INDEX_RE = /(_INDEX$|^INDEX_|NIFTY|SENSEX|BSE_\d|BANKEX|MIDCAP|SMALLCAP|LARGECAP)/;
const LEGACY_KEY = "stocktracker_v1";

export function isValidSymbol(value: unknown): value is string {
  return typeof value === "string" && SYMBOL_RE.test(value);
}

export function isIndexTicker(ticker: string): boolean {
  return INDEX_RE.test(ticker.toUpperCase());
}

/** Keeps only well-formed entries. Returns null when the request itself is malformed. */
export function sanitizeSymbols(raw: unknown, max = 200): SymbolInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > max) return null;
  const out: SymbolInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { ticker, exchange, yahooSymbol, isIndex } = item as Record<string, unknown>;
    if (!isValidSymbol(ticker) || (exchange !== "NSE" && exchange !== "BSE")) continue;
    const clean: SymbolInput = { ticker, exchange };
    if (isValidSymbol(yahooSymbol)) clean.yahooSymbol = yahooSymbol;
    if (isIndex === true) clean.isIndex = true;
    out.push(clean);
  }
  return out;
}

/**
 * Visitors who are not signed in may only look up stocks the server already
 * knows (the stock list or the shared price cache) and market indices.
 * Their own provider symbol hints are dropped unless they name an index.
 */
export function filterForVisitor(symbols: SymbolInput[], known: Set<string>): SymbolInput[] {
  const out: SymbolInput[] = [];
  for (const s of symbols) {
    const index = isIndexTicker(s.ticker);
    if (!index && !known.has(s.ticker.toUpperCase())) continue;
    const clean: SymbolInput = { ticker: s.ticker, exchange: s.exchange };
    if (index && s.yahooSymbol && /^\^[A-Z0-9]{2,15}$/.test(s.yahooSymbol)) clean.yahooSymbol = s.yahooSymbol;
    out.push(clean);
  }
  return out;
}

/** Signed-in users may refresh shared data only for known stocks, indices, or stocks they saved. */
export function filterForUser<T extends { ticker: string }>(symbols: T[], known: Set<string>, saved: Set<string>): T[] {
  return symbols.filter(s => {
    const t = s.ticker.toUpperCase();
    return isIndexTicker(t) || known.has(t) || saved.has(t);
  });
}

/** Role claim of a bearer token, read without verifying it. Use only to skip work, never to grant access. */
export function unverifiedTokenRole(authHeader: string | null): string | null {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const part = authHeader.slice(7).trim().split(".")[1];
  if (!part) return null;
  try {
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const role = JSON.parse(json)?.role;
    return typeof role === "string" ? role : null;
  } catch {
    return null;
  }
}

/** Reads the app's saved-list encoding and returns the stock symbols in it. */
export function decodeSavedTickers(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const bytes = atob(value);
    let text = "";
    for (let i = 0; i < bytes.length; i++) {
      text += String.fromCharCode(bytes.charCodeAt(i) ^ LEGACY_KEY.charCodeAt(i % LEGACY_KEY.length));
    }
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string") : [];
  } catch {
    return [];
  }
}
