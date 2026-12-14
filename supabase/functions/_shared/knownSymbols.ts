import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getUserIdFromAuthHeader } from "./auth.ts";
import { decodeSavedTickers, unverifiedTokenRole } from "./symbolRules.ts";

// deno-lint-ignore no-explicit-any
type Client = any;

export function serviceClient(): Client {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

export interface Caller { trusted: boolean; userId: string | null }

/** Identifies the caller: another backend function, a signed-in user, or a visitor. */
export async function identifyCaller(req: Request): Promise<Caller> {
  const authHeader = req.headers.get("Authorization");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (serviceKey && authHeader === `Bearer ${serviceKey}`) return { trusted: true, userId: null };
  // The public key never belongs to a user, so skip the round trip for it.
  if (unverifiedTokenRole(authHeader) === "anon") return { trusted: false, userId: null };
  return { trusted: false, userId: await getUserIdFromAuthHeader(authHeader) };
}

/** Symbols the server already tracks: the stock list and the shared price cache. */
export async function knownTickers(sb: Client, tickers: string[]): Promise<Set<string>> {
  const wanted = [...new Set(tickers.flatMap(t => [t, t.toUpperCase()]))];
  const known = new Set<string>();
  if (wanted.length === 0) return known;
  const [universe, cache] = await Promise.all([
    sb.from("stock_universe").select("ticker").in("ticker", wanted),
    sb.from("cached_stock_prices").select("ticker").in("ticker", wanted),
  ]);
  for (const row of [...(universe.data ?? []), ...(cache.data ?? [])]) known.add(String(row.ticker).toUpperCase());
  return known;
}

/** Symbols the user saved in watchlists, favourites or portfolio. */
export async function savedTickers(sb: Client, userId: string): Promise<Set<string>> {
  const [lists, prefs, favourites, holdings] = await Promise.all([
    sb.from("user_watchlists").select("tickers").eq("user_id", userId),
    sb.from("user_preferences").select("watchlist").eq("user_id", userId),
    sb.from("user_favourites").select("ticker").eq("user_id", userId),
    sb.from("portfolio_holdings").select("ticker").eq("user_id", userId),
  ]);
  const saved = new Set<string>();
  for (const row of lists.data ?? []) decodeSavedTickers(row.tickers).forEach(t => saved.add(t.toUpperCase()));
  for (const row of prefs.data ?? []) decodeSavedTickers(row.watchlist).forEach(t => saved.add(t.toUpperCase()));
  for (const row of [...(favourites.data ?? []), ...(holdings.data ?? [])]) saved.add(String(row.ticker).toUpperCase());
  return saved;
}
