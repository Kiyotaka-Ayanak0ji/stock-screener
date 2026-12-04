import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Favourites from "@/pages/Favourites";

const fetchLivePricesMock = vi.fn();
const MOCK_USER = { id: "u1", email: "user@example.com" };
const MOCK_FAVOURITES = [
  {
    id: "f1",
    ticker: "RELIANCE",
    name: "Reliance Industries",
    exchange: "NSE" as const,
    is_index: false,
    yahoo_symbol: "RELIANCE.NS",
    screener_code: null,
    created_at: "2026-01-01T00:00:00Z",
  },
];
const MOCK_PENDING = new Set<string>();
const MOCK_REMOVE = vi.fn();
const MOCK_REFRESH = vi.fn();
const MOCK_STOCKS: never[] = [];

vi.mock("@/lib/growwApi", () => ({
  fetchLivePrices: (...args: unknown[]) => fetchLivePricesMock(...args),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: MOCK_USER, isLoading: false }),
}));

vi.mock("@/contexts/FavouritesContext", () => ({
  useFavourites: () => ({
    favourites: MOCK_FAVOURITES,
    loading: false,
    error: null,
    removeFavourite: MOCK_REMOVE,
    pendingTickers: MOCK_PENDING,
    refresh: MOCK_REFRESH,
  }),
}));

vi.mock("@/contexts/StockContext", () => ({
  useStocks: () => ({ stocks: MOCK_STOCKS, isMarketOpen: true }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: () => Promise.resolve({ data: [] }),
      }),
    }),
  },
}));

vi.mock("@/components/Header", () => ({ default: () => <div data-testid="header" /> }));
vi.mock("@/components/BottomNav", () => ({ default: () => <div data-testid="bottom-nav" /> }));

describe("Favourites live prices and 5-second auto-refresh", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    fetchLivePricesMock.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it("displays prices from EXCHANGE_TICKER keys and refreshes every 5 seconds", async () => {
    fetchLivePricesMock
      .mockResolvedValueOnce({ NSE_RELIANCE: { ltp: 2500, close: 2400 } })
      .mockResolvedValueOnce({ NSE_RELIANCE: { ltp: 2525, close: 2400 } });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Favourites />
        </MemoryRouter>
      );
      await Promise.resolve();
    });

    expect(fetchLivePricesMock).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("₹2,500.00");
    expect(container.textContent).toContain("+4.17%");

    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });

    expect(fetchLivePricesMock).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("₹2,525.00");
    expect(container.textContent).toContain("+5.21%");
  });
});