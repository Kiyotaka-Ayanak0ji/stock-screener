import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getUserIdFromAuthHeader } from "../_shared/auth.ts";
import { createTrustedCacheHandler } from "../_shared/trustedCache.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Requests select stocks only. All values written to the shared cache must
// originate from the server's market-data service, never from a browser.
Deno.serve(createTrustedCacheHandler({
  authorize: async req => {
    const authHeader = req.headers.get("Authorization");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (serviceKey && authHeader === `Bearer ${serviceKey}`) return true;
    return Boolean(await getUserIdFromAuthHeader(authHeader));
  },
  fetchQuotes: async symbols => {
    const client = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const { data, error } = await client.functions.invoke("stock-proxy", { body: { symbols } });
    if (error || !data || typeof data !== "object" || Array.isArray(data)) throw new Error("Quote lookup failed");
    return data;
  },
  readCache: async symbols => {
    const client = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const { data, error } = await client.from("cached_stock_prices").select("*")
      .in("ticker", symbols.map(s => s.ticker));
    if (error) throw new Error("Cache lookup failed");
    return data ?? [];
  },
  writeCache: async rows => {
    const client = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const { error } = await client.from("cached_stock_prices").upsert(rows, { onConflict: "ticker,exchange" });
    if (error) throw new Error("Cache write failed");
  },
}, corsHeaders));
