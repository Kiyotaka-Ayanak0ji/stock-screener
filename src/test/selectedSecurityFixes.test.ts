import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import ts from "typescript";
import { generateShareToken } from "../lib/shareToken";
import { paymentSubscriptionDates } from "../../supabase/functions/_shared/paymentValidity";
import { createTrustedCacheHandler } from "../../supabase/functions/_shared/trustedCache";
import { hasPremiumEntitlement } from "../../supabase/functions/_shared/premiumEntitlement";

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("selected security protections", () => {
  it("free and Pro accounts cannot send Premium price alerts", () => {
    expect(hasPremiumEntitlement({ plan: "free", status: "trial" })).toBe(false);
    expect(hasPremiumEntitlement({ plan: "monthly", status: "active" })).toBe(false);
  });

  it("Premium and Premium Plus accounts can send paid alerts", () => {
    expect(hasPremiumEntitlement({ plan: "premium_monthly", status: "active" })).toBe(true);
    expect(hasPremiumEntitlement({ plan: "premium_plus_monthly", status: "active" })).toBe(true);
  });

  it("expired subscriptions cannot authorize paid alerts", () => {
    expect(hasPremiumEntitlement({ plan: "premium_yearly", status: "active", subscription_ends_at: "2026-01-01" }, Date.parse("2026-12-06"))).toBe(false);
  });

  it("generates 256-bit share tokens without predictable randomness", () => {
    vi.spyOn(Math, "random").mockImplementation(() => { throw new Error("Insecure randomness"); });
    const token = generateShareToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(generateShareToken()).not.toBe(token);
  });

  it("a repeated monthly payment cannot extend the 30-day entitlement", () => {
    vi.useFakeTimers();
    const paidAt = Date.parse("2026-01-01T00:00:00Z") / 1000;
    vi.setSystemTime(new Date("2026-01-01"));
    const first = paymentSubscriptionDates(paidAt, "premium_monthly");
    expect(first.endsAt).toBe("2026-01-31T00:00:00.000Z");
    vi.setSystemTime(new Date("2026-12-06"));
    expect(paymentSubscriptionDates(paidAt, "premium_monthly")).toEqual(first);
  });

  it("a yearly payment expires 365 days after its original payment", () => {
    expect(paymentSubscriptionDates(Date.parse("2026-01-01") / 1000, "premium_plus_yearly").endsAt)
      .toBe("2027-01-01T00:00:00.000Z");
  });

  it("rejects missing payment timestamps rather than granting fresh access", () => {
    expect(() => paymentSubscriptionDates(undefined, "monthly")).toThrow();
  });

  const request = (rows: unknown[]) => new Request("http://localhost/cache", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows }),
  });
  const dependencies = () => ({
    authorize: vi.fn(async () => true),
    fetchQuotes: vi.fn(async () => ({ NSE_RELIANCE: { ltp: 2500, close: 2450, marketCap: 1e12 } })),
    readCache: vi.fn(async () => [{ ticker: "RELIANCE", exchange: "NSE", volume: 42 }]),
    writeCache: vi.fn(async (_rows: Record<string, unknown>[]) => {}),
  });

  it("writes only trusted provider prices, ignoring all supplied values", async () => {
    const deps = dependencies();
    const response = await createTrustedCacheHandler(deps, {})(request([
      { ticker: "RELIANCE", exchange: "NSE", price: 999999, previous_close: 1, market_cap: 1, name: "Fabricated" },
    ]));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, written: 1 });
    expect(deps.fetchQuotes).toHaveBeenCalledWith([{ ticker: "RELIANCE", exchange: "NSE" }]);
    expect(deps.writeCache.mock.calls[0]?.[0][0]).toMatchObject({
      price: 2500, previous_close: 2450, change: 50, market_cap: 100000, name: "RELIANCE", volume: 42,
    });
  });

  it("does not fall back to fabricated prices when a provider has no quote", async () => {
    const deps = { ...dependencies(), fetchQuotes: vi.fn(async () => ({})) };
    const response = await createTrustedCacheHandler(deps, {})(request([{ ticker: "RELIANCE", exchange: "NSE", price: 999999 }]));
    expect(await response.json()).toEqual({ ok: true, written: 0 });
    expect(deps.writeCache).not.toHaveBeenCalled();
  });

  it("unauthenticated cache requests cannot query providers or change prices", async () => {
    const deps = { ...dependencies(), authorize: vi.fn(async () => false) };
    expect((await createTrustedCacheHandler(deps, {})(request([{ ticker: "RELIANCE", exchange: "NSE" }]))).status).toBe(401);
    expect(deps.fetchQuotes).not.toHaveBeenCalled();
    expect(deps.writeCache).not.toHaveBeenCalled();
  });

  it("invalid stock selectors never reach the market provider", async () => {
    const deps = dependencies();
    expect((await createTrustedCacheHandler(deps, {})(request([{ ticker: "../other", exchange: "NSE" }]))).status).toBe(400);
    expect(deps.fetchQuotes).not.toHaveBeenCalled();
  });

  it("anonymous verification never reads private debug settings", async () => {
    const source = readFileSync("supabase/functions/verify-stock-screener/index.ts", "utf8").replace(/^import .*;\n/gm, "");
    const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
    const getDebug = new Function("Deno", `${compiled}\nreturn isDebugEnabled;`)({
      env: { get: () => "" }, serve: () => {},
    }) as (client: unknown, authenticated: boolean) => Promise<boolean>;
    const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: true } }) }) }) }));
    expect(await getDebug({ from }, false)).toBe(false);
    expect(from).not.toHaveBeenCalled();
    expect(await getDebug({ from }, true)).toBe(true);
    expect(from).toHaveBeenCalledOnce();
  });

  it("re-subscribing permanently invalidates the previous unsubscribe link", async () => {
    const record: Record<string, unknown> = { id: "token-row", email: "test@example.test", token: "old-token", used_at: "2026-01-01" };
    let suppressed = true;
    const user = { id: "user-1", email: record.email };
    const client = {
      auth: { getUser: async () => ({ data: { user }, error: null }) },
      from: (table: string) => {
        let patch: Record<string, unknown> | undefined;
        let deleting = false;
        const filters: [string, unknown][] = [];
        const execute = () => {
          const matches = filters.every(([key, value]) => record[key] === value);
          if (table === "email_unsubscribe_tokens" && matches && patch) Object.assign(record, patch);
          if (table === "suppressed_emails" && deleting) suppressed = false;
          return { data: table === "email_unsubscribe_tokens" && matches ? { ...record } : null, error: null };
        };
        const query = {
          update: (value: Record<string, unknown>) => { patch = value; return query; },
          delete: () => { deleting = true; return query; },
          eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
          select: () => query,
          single: async () => execute(),
          then: (resolve: (value: ReturnType<typeof execute>) => unknown) => Promise.resolve(execute()).then(resolve),
        };
        return query;
      },
    };
    let handler: ((req: Request) => Promise<Response>) | undefined;
    const source = readFileSync("supabase/functions/handle-email-unsubscribe/index.ts", "utf8").replace(/^import .*;\n/gm, "");
    const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
    new Function("createClient", "Deno", "crypto", compiled)(() => client, {
      env: { get: () => "test-config" }, serve: (value: typeof handler) => { handler = value; },
    }, webcrypto);
    if (!handler) throw new Error("No unsubscribe handler registered");
    const post = (body: unknown) => new Request("http://localhost/unsubscribe", {
      method: "POST", headers: { Authorization: "Bearer test-session" }, body: JSON.stringify(body),
    });
    expect((await handler(post({ action: "resubscribe", user_id: "user-1" }))).status).toBe(200);
    expect(record.token).not.toBe("old-token");
    expect(suppressed).toBe(false);
    expect(await (await handler(post({ token: "old-token", confirm: true }))).json()).toEqual({ error: "Invalid or expired token" });
    expect(suppressed).toBe(false);
  });
});