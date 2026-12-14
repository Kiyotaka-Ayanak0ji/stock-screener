import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import {
  decodeSavedTickers, filterForUser, filterForVisitor, sanitizeSymbols, unverifiedTokenRole,
} from "../../supabase/functions/_shared/symbolRules";
import { encrypt } from "../lib/stockData";
import { ChartStyle } from "../components/ui/chart";

describe("stock lookup rules", () => {
  it("drops malformed symbols and rejects malformed requests", () => {
    expect(sanitizeSymbols("RELIANCE")).toBeNull();
    expect(sanitizeSymbols([])).toBeNull();
    expect(sanitizeSymbols(Array(201).fill({ ticker: "TCS", exchange: "NSE" }))).toBeNull();
    expect(sanitizeSymbols([
      { ticker: "M&M", exchange: "NSE", price: 5 },
      { ticker: "../etc", exchange: "NSE" },
      { ticker: "TCS", exchange: "NYSE" },
      { ticker: "TCS", exchange: "BSE", yahooSymbol: "x y" },
    ])).toEqual([{ ticker: "M&M", exchange: "NSE" }, { ticker: "TCS", exchange: "BSE" }]);
  });

  it("limits visitors to tracked stocks and indices", () => {
    const known = new Set(["RELIANCE"]);
    expect(filterForVisitor([
      { ticker: "RELIANCE", exchange: "NSE", yahooSymbol: "AAPL" },
      { ticker: "AAPL", exchange: "NSE" },
      { ticker: "NIFTY_50", exchange: "NSE", yahooSymbol: "^NSEI" },
      { ticker: "SENSEX", exchange: "BSE", yahooSymbol: "AAPL", isIndex: true },
    ], known)).toEqual([
      { ticker: "RELIANCE", exchange: "NSE" },
      { ticker: "NIFTY_50", exchange: "NSE", yahooSymbol: "^NSEI" },
      { ticker: "SENSEX", exchange: "BSE" },
    ]);
  });

  it("lets a signed-in user refresh only tracked or saved stocks", () => {
    const rows = [{ ticker: "TCS" }, { ticker: "MYSME" }, { ticker: "RANDOM" }, { ticker: "BSE_500" }];
    expect(filterForUser(rows, new Set(["TCS"]), new Set(["MYSME"])).map(r => r.ticker))
      .toEqual(["TCS", "MYSME", "BSE_500"]);
  });

  it("reads saved watchlists in the app's own encoding", () => {
    expect(decodeSavedTickers(encrypt(JSON.stringify(["RELIANCE", "M&M"])))).toEqual(["RELIANCE", "M&M"]);
    expect(decodeSavedTickers("not base64!")).toEqual([]);
    expect(decodeSavedTickers(encrypt("{}"))).toEqual([]);
  });

  it("reads a token role without trusting it", () => {
    const token = `x.${btoa(JSON.stringify({ role: "anon" }))}.y`;
    expect(unverifiedTokenRole(`Bearer ${token}`)).toBe("anon");
    expect(unverifiedTokenRole("Bearer junk")).toBeNull();
    expect(unverifiedTokenRole(null)).toBeNull();
  });
});

describe("chart styles", () => {
  it("never writes saved text into the style block", () => {
    const { container } = render(ChartStyle({
      id: "chart-a",
      config: {
        "</style><img src=x onerror=alert(1)>": { color: "red" },
        safe: { color: "red;}</style><script>" },
        gainLoss: { color: "hsl(var(--primary))" },
      },
    })!);
    const css = container.querySelector("style")!.innerHTML;
    expect(css).toContain("--color-gainLoss: hsl(var(--primary));");
    expect(css).not.toContain("<");
    expect(css).not.toContain("--color-safe");
    expect(container.querySelector("img")).toBeNull();
  });
});
