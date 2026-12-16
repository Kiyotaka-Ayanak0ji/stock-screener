import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import {
  TrendingUp,
  ArrowRight,
  Rocket,
  Star,
  Bell,
  Share2,
  Wrench,
  Terminal,
  Info,
  Search,
  X,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { DOC_SEARCH_INDEX, buildTroubleshootingEntries, searchDocs, type DocSearchEntry } from "@/lib/docsSearchIndex";
import { CodeBlock } from "@/components/docs/CodeBlock";


const SECTIONS = [
  { id: "getting-started", label: "Getting started" },
  { id: "watchlists", label: "Watchlists & screener" },
  { id: "favourites", label: "Favourites" },
  { id: "ai-summary", label: "Weekly AI summary" },
  { id: "privacy", label: "Data & privacy" },
  { id: "alerts", label: "Alerts & email" },
  { id: "sharing", label: "Sharing & export" },
  { id: "self-hosting", label: "Self-hosting" },
  { id: "troubleshooting", label: "Troubleshooting" },
];

const TROUBLESHOOTING = [
  {
    q: "My watchlist shows fewer stocks than I added",
    a: "Check the active filters (Data completeness, sector, price range) in the toolbar, a filter can hide rows. Clear all filters, then press Refresh Now. Duplicate tickers are merged automatically.",
  },
  {
    q: "Prices look stale or a column shows a dash",
    a: "Dashboard automatic updates run during market hours (9:15 to 15:30 IST, Monday to Friday). Favourites and manual refresh use separate refresh rules. A dash means a value is unavailable or not applicable; indices, for example, do not have traded volume or company market cap.",
  },
  {
    q: "Auto-refresh isn’t running",
    a: "Dashboard 5-second auto-refresh is a Premium Plus feature. Enable it in Profile > Preferences, keep the tab visible (polling pauses on hidden tabs), and check that the market is open. The Favourites page refreshes every 5 seconds automatically while visible.",
  },
  {
    q: "I never received the verification email",
    a: "Check your spam or junk folder first. Use Check Now on the verification screen after confirming, or request a new link. Account verification emails are separate from optional digest notifications.",
  },
  {
    q: "Sign-up rejects my password",
    a: "Passwords are checked against known breach lists, so common passwords are blocked even when they look complex. Use at least 8 characters mixing upper case, lower case, a digit and a symbol, the live checklist on the sign-up form shows what is still missing.",
  },
  {
    q: "Google sign-in fails with “Unsupported provider”",
    a: "The Google provider is not enabled on your backend project, or the current origin is missing from the allowed redirect URLs. Add both the site URL and the preview URL to the auth configuration.",
  },
  {
    q: "A ticker cannot be found when adding a stock",
    a: "Search by NSE/BSE symbol rather than company name, and use the exact index identifier for indices. If the quote resolves but fields are empty, the app automatically reconciles the value once per session against the reference source.",
  },
  {
    q: "The published app is blank",
    a: "Check the page error and frontend connection settings. Missing build-time settings are one possible cause. For a standalone installation, configure its public backend connection and rebuild. Managed project connection values are supplied by Lovable Cloud.",
  },
];

const SectionHeading = ({
  id,
  icon: Icon,
  title,
  intro,
  plan,
}: {
  id: string;
  icon: React.ElementType;
  title: string;
  intro: string;
  plan?: string;
}) => (
  <div id={id} className="scroll-mt-28">
    <h2 className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xl font-semibold tracking-tight">
      <Icon className="h-5 w-5 text-primary" />
      {title}
      {plan && (
        <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium tracking-normal text-primary">
          {plan}
        </span>
      )}
    </h2>
    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{intro}</p>
  </div>
);

const Step = ({ n, children }: { n: string; children: React.ReactNode }) => (
  <li className="flex gap-3 border-l border-border/70 pl-4 py-1.5">
    {n === "•" ? (
      <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
    ) : (
      <span className="font-mono text-[11px] text-primary pt-0.5">{n}</span>
    )}
    <span className="text-sm text-muted-foreground leading-relaxed">{children}</span>
  </li>
);

const Callout = ({ children }: { children: React.ReactNode }) => (
  <div className="mt-5 flex gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
    <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" />
    <p className="text-sm text-muted-foreground leading-relaxed">{children}</p>
  </div>
);

const KIND_LABEL: Record<DocSearchEntry["kind"], string> = {
  section: "Section",
  step: "Guide",
  command: "Command",
  issue: "Fix",
  limit: "Limits",
};

const Documentation = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [active, setActive] = useState(SECTIONS[0].id);
  const [query, setQuery] = useState("");
  const [openIssue, setOpenIssue] = useState<string | undefined>(undefined);
  const [highlighted, setHighlighted] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => [...DOC_SEARCH_INDEX, ...buildTroubleshootingEntries(TROUBLESHOOTING)], []);
  const results = useMemo(() => searchDocs(entries, query), [entries, query]);
  const searching = query.trim().length >= 2;

  useEffect(() => setHighlighted(0), [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && ["INPUT", "TEXTAREA"].includes(target.tagName);
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
      if (e.key === "Escape" && typing) {
        setQuery("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-120px 0px -65% 0px", threshold: 0 },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  const goToResult = (entry: DocSearchEntry) => {
    if (entry.accordionValue) setOpenIssue(entry.accordionValue);
    setQuery("");
    searchRef.current?.blur();
    window.setTimeout(() => scrollTo(entry.section), 60);
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      goToResult(results[highlighted]);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="fixed top-0 inset-x-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="max-w-7xl mx-auto flex items-center justify-between px-3 sm:px-6 h-14 sm:h-16">
          <button onClick={() => navigate("/")} className="flex items-center gap-2" aria-label="Back to home">
            <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
            <span className="text-base sm:text-lg font-bold tracking-tight">
              Equity<span className="text-primary">IQ</span>
            </span>
            <span className="hidden sm:inline ml-2 text-sm text-muted-foreground border-l border-border pl-2">
              Documentation
            </span>
          </button>
          <div className="flex items-center gap-1 sm:gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/faq")} className="hidden sm:inline-flex">
              FAQ
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate("/support")} className="hidden sm:inline-flex">
              Support
            </Button>
            {user ? (
              <Button onClick={() => navigate("/dashboard")} size="sm" className="text-xs sm:text-sm">
                Dashboard <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button size="sm" onClick={() => navigate("/auth")} className="text-xs sm:text-sm">
                Get Started <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 ml-1" />
              </Button>
            )}
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-24 sm:pt-28 pb-24 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Sidebar */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="sticky top-28 space-y-6">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-3">
                On this page
              </p>
              <nav className="flex flex-col gap-0.5">
                {SECTIONS.map((s) => {
                  const isActive = active === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => scrollTo(s.id)}
                      className={`text-left rounded-md px-3 py-2 text-sm transition-colors border-l-2 ${
                        isActive
                          ? "border-primary bg-primary/10 text-primary font-medium"
                          : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </nav>
            </div>

          </div>
        </aside>

        {/* Content */}
        <main className="lg:col-span-9 space-y-12 sm:space-y-14 min-w-0">
          <header
            className="border-b border-border pb-8"
          >
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">EquityIQ documentation</h1>
            <p className="mt-3 max-w-2xl text-base text-muted-foreground leading-relaxed">
              Reference for the screener, watchlists, favourites, alerts, sharing and self-hosting, plus fixes for
              common issues.
            </p>

            {/* Search */}
            <div className="relative mt-6 max-w-xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                ref={searchRef}
                type="text"
                role="searchbox"
                aria-label="Search the documentation"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKeyDown}
                placeholder="Search commands, errors and setup steps"
                className="w-full rounded-xl border border-border bg-card/60 py-3 pl-11 pr-24 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 transition-colors"
              />
              {query ? (
                <button
                  onClick={() => {
                    setQuery("");
                    searchRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted/60"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-2 py-1 font-mono text-[10px] text-muted-foreground">
                  ⌘K
                </kbd>
              )}

              {searching && (
                <div className="absolute z-40 mt-2 w-full overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
                  {results.length === 0 ? (
                    <p className="px-4 py-5 text-sm text-muted-foreground">
                      No matches for “{query.trim()}”. Try a command like <span className="font-mono">npm run dev</span>{" "}
                      or a keyword like <span className="font-mono">verification</span>.
                    </p>
                  ) : (
                    <ul className="max-h-[22rem] overflow-y-auto py-1">
                      {results.map((r, i) => (
                        <li key={`${r.section}-${r.title}`}>
                          <button
                            onMouseEnter={() => setHighlighted(i)}
                            onClick={() => goToResult(r)}
                            className={`w-full px-4 py-3 text-left transition-colors ${
                              i === highlighted ? "bg-primary/10" : "hover:bg-muted/50"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-primary">
                                {KIND_LABEL[r.kind]}
                              </span>
                              <span
                                className={`text-sm font-medium ${
                                  r.kind === "command" ? "font-mono" : ""
                                } text-foreground`}
                              >
                                {r.title}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{r.body}</p>
                            <p className="mt-1 text-[11px] text-muted-foreground/70">{r.sectionLabel}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 lg:hidden">
              {SECTIONS.map((s) => (
                <Button key={s.id} variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => scrollTo(s.id)}>
                  {s.label}
                </Button>
              ))}
            </div>
          </header>

          <section>
            <SectionHeading
              id="getting-started"
              icon={Rocket}
              title="Getting started"
              intro="Four steps from a new account to a live watchlist."
            />
            <ol className="mt-5 space-y-1">
              <Step n="01">Create an account with email and password, or continue with Google.</Step>
              <Step n="02">Confirm the verification email, check spam if it does not arrive within a minute.</Step>
              <Step n="03">
                The guided walkthrough runs on first login and can be replayed from Profile at any time.
              </Step>
              <Step n="04">Every new account starts on a 15-day trial with full Pro access.</Step>
            </ol>
          </section>

          <section>
            <SectionHeading
              id="watchlists"
              icon={TrendingUp}
              title="Watchlists & screener"
              intro="Add instruments, shape the table, and control when data refreshes."
            />
            <ul className="mt-5 space-y-1">
              <Step n="•">Add stocks by NSE/BSE symbol; indices are supported alongside regular equities.</Step>
              <Step n="•">
                Sort any column, and filter by sector, price band or data completeness (Complete vs Partial).
              </Step>
              <Step n="•">Choose which columns are visible. The layout is saved to your account.</Step>
              <Step n="•">
                Use <strong className="text-foreground">Refresh Now</strong> for an on-demand update; Premium Plus can
                enable a 5-second auto-refresh that pauses when the tab is hidden or the market is closed.
              </Step>
            </ul>
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { plan: "Free", limit: "1 × 20" },
                { plan: "Pro", limit: "5 × 20" },
                { plan: "Premium", limit: "20 × 50" },
                { plan: "Premium Plus", limit: "50 × 100" },
              ].map((p) => (
                <div key={p.plan} className="rounded-xl border border-border bg-card/50 p-4">
                  <p className="text-xs text-muted-foreground">{p.plan}</p>
                  <p className="mt-1 font-mono text-base text-foreground">{p.limit}</p>
                </div>
              ))}
            </div>
            <Callout>Limits read as watchlists × stocks per watchlist.</Callout>
          </section>

          <section>
            <SectionHeading
              id="favourites"
              icon={Star}
              title="Favourites"
              intro="One starred set shared across every watchlist."
            />
            <ul className="mt-5 space-y-1">
              <Step n="•">Star a stock to save it in your account-wide Favourites list.</Step>
              <Step n="•">
                The Favourites page loads cached prices immediately, refreshes live quotes every 5 seconds while visible,
                and supports one-click removal.
              </Step>
              <Step n="•">Favourites sync to your account, so they follow you to any device.</Step>
            </ul>
          </section>

          <section>
            <SectionHeading
              id="ai-summary"
              icon={FileText}
              title="Weekly AI summary"
              plan="Pro and above"
              intro="An on-request explanation of this week's portfolio and market changes, with evidence-based insights beside it."
            />
            <ul className="mt-5 space-y-1">
              <Step n="•">
                Press <strong className="text-foreground">Generate summary</strong> on the dashboard. A summary is
                prepared only on request, and the saved summary for the week is shown again without a new run.
              </Step>
              <Step n="•">
                It is based only on saved portfolio activity and saved stock and index prices. It explains changes and
                does not give investment advice.
              </Step>
              <Step n="•">
                <strong className="text-foreground">Portfolio insights</strong> appear beside the summary. Each one is
                labeled, states a recorded figure, and shows the evidence behind it, such as the largest price effect,
                the largest holding, the range of price moves and the week's recorded activity. Insights are calculated
                by the app, not written by an AI model, and never include buy or sell advice.
              </Step>
              <Step n="•">
                The summary is kept short and sticks to the week's figures. A reply that contains advice, an opinion,
                a forecast or a link is discarded and the next model is used.
              </Step>
              <Step n="•">
                In Profile, under AI models, choose a Low, Medium or High effort level, add one custom model, and
                check which models are working. An unavailable model is skipped automatically.
              </Step>
            </ul>
            <Callout>The weekly AI summary requires a paid Pro, Premium or Premium Plus plan. It is not part of the trial.</Callout>
          </section>

          <section>
            <SectionHeading
              id="privacy"
              icon={ShieldCheck}
              title="Data & privacy"
              intro="What the weekly summary uses, what an AI model receives, and where records are kept."
            />
            <ul className="mt-5 space-y-1">
              <Step n="•">
                <strong className="text-foreground">What is used.</strong> Your saved holdings (symbol, exchange and
                quantity), the portfolio changes recorded during the week, and saved stock and index prices. Notes,
                watchlists and alerts are not used.
              </Step>
              <Step n="•">
                <strong className="text-foreground">What the AI model receives.</strong> Only plain market symbols,
                quantities, prices, value figures, counts and dates, and only when you press Generate summary. Your
                name, email address, account identifier and notes are never sent.
              </Step>
              <Step n="•">
                <strong className="text-foreground">How the AI is used.</strong> An open-source model hosted on NVIDIA
                NIM writes the summary text from those figures. It cannot browse, take actions, or see anything else
                in your account. Its reply is checked before it is shown.
              </Step>
              <Step n="•">
                <strong className="text-foreground">Where records are kept.</strong> Weekly snapshots and the saved
                summary are encrypted separately for each account and stored in the app's cloud database. They are not
                kept in your browser or on any team member's personal device, and other accounts cannot read them.
              </Step>
              <Step n="•">
                <strong className="text-foreground">What it is used for.</strong> Preparing your own summary and
                insights, and nothing else. Past prices are never reconstructed: a weekly comparison appears only once
                an earlier snapshot exists.
              </Step>
            </ul>
            <Callout>
              The summary and insights describe recorded figures. They are not investment advice and never recommend
              buying, selling or holding a stock.
            </Callout>
          </section>

          <section>
            <SectionHeading
              id="alerts"
              icon={Bell}
              title="Alerts & email"
              intro="Price thresholds, market alerts, and optional email summaries."
            />
            <ul className="mt-5 space-y-1">
              <Step n="•">
                Price triggers fire when a stock crosses your upper or lower bound (Premium and above).
              </Step>
              <Step n="•">
                Smart Alerts detect session high/low breaks and volume-flow spikes during market hours, with per-day
                deduplication and cooldowns so the same signal is not repeated.
              </Step>
              <Step n="•">
                Digest emails respect the Email opt-in toggle in Profile. Monthly Activity Reports (Premium and above)
                have an independent toggle and summarize account counts and cached stock movers.
              </Step>
            </ul>
          </section>


          <section>
            <SectionHeading
              id="sharing"
              icon={Share2}
              title="Sharing & export"
              plan="Premium and above"
              intro="Read-only watchlist snapshots and image or PDF exports."
            />
            <ul className="mt-5 space-y-1">
              <Step n="•">Export a watchlist as an image or PDF snapshot.</Step>
              <Step n="•">Generate a read-only share link that works without an account.</Step>
              <Step n="•">Home-screen installation depends on browser support. Full offline loading is not guaranteed.</Step>
            </ul>
          </section>

          <section>
            <SectionHeading
              id="self-hosting"
              icon={Terminal}
              title="Development and self-hosting"
              intro="Node.js 20 or later builds the React frontend. A separate compatible backend supplies accounts, data access, and Deno functions. The included containers do not install that complete backend."
            />
            <CodeBlock
              label="Local setup"
              code={`npm install          # install dependencies
npm run dev          # local dev server on http://localhost:8080
npm run build        # production bundle -> dist/
npm run preview      # serve the production build
npm run lint         # eslint
npm run test         # vitest`}
            />
            <CodeBlock
              label="Owner-controlled database migrations"
              code={`./scripts/migrate.sh status
./scripts/migrate.sh up`}
            />

            <Callout>
              The migration runner requires a private database connection and psql. Review MIGRATION.md before using it;
              the baseline replaces policy and function definitions. Managed connections are supplied by Lovable Cloud.
              Setup.md and DEPLOYMENT.md cover standalone configuration; API.md covers function contracts.
            </Callout>
          </section>

          <section>
            <SectionHeading
              id="troubleshooting"
              icon={Wrench}
              title="Troubleshooting"
              intro="The most frequently reported issues and their resolutions."
            />
            <div className="mt-5 rounded-2xl border border-border divide-y divide-border overflow-hidden bg-card/40">
              <Accordion
                type="single"
                collapsible
                className="w-full"
                value={openIssue}
                onValueChange={(v) => setOpenIssue(v || undefined)}
              >
                {TROUBLESHOOTING.map((item, i) => (
                  <AccordionItem key={i} value={`t-${i}`} className="border-b-0 px-5">
                    <AccordionTrigger className="text-sm text-left hover:no-underline">{item.q}</AccordionTrigger>
                    <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                      {item.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </section>

          <footer className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-border pt-8">
            <p className="text-sm text-muted-foreground">Issue not covered here? Send us the details.</p>
            <Button onClick={() => navigate("/support")}>
              Contact support <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </footer>
        </main>
      </div>
    </div>
  );
};

export default Documentation;
