import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { TrendingUp, ArrowRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

type FaqItem = { q: string; a?: string | null; richAnswer?: React.ReactNode; plan?: string };

const FAQ_GROUPS: Array<{ id: string; title: string; items: FaqItem[] }> = [
  {
    id: "plans",
    title: "Plans and billing",
    items: [
      {
        q: "Is EquityIQ free to use?",
        a: "Yes. Without an account you can use the Guest tier: one watchlist with up to 20 stocks. New accounts include 15 days of Pro access. After the trial, your saved watchlists stay readable and a paid plan is needed to keep changing them.",
      },
      {
        q: "What plans are available and what's included?",
        a: null,
        richAnswer: (
          <div className="space-y-2">
            <p>We offer four tiers:</p>
            <ul className="list-disc list-inside space-y-1.5 ml-1">
              <li>
                <strong className="text-foreground">Guest (Free)</strong>: 1 watchlist with up to 20 stocks,
                basic price data, automatic data verification, light &amp; dark mode.
              </li>
              <li>
                <strong className="text-foreground">Pro ($5/mo or $50/yr)</strong>: Up to 5 watchlists × 20
                stocks, column customization, real-time updates, Smart Alerts, Favourites, and the weekly AI
                summary with AI model preferences.
              </li>
              <li>
                <strong className="text-foreground">Premium ($20/mo or $200/yr)</strong>: Up to 20 watchlists
                × 50 stocks, advanced filters, price trigger alerts with email, event tags, notes, the stock
                detail sheet, export/share, portfolio dashboard with sector analysis, monthly activity report,
                and everything in Pro.
              </li>
              <li>
                <strong className="text-foreground">Premium Plus ($40/mo or $400/yr)</strong>: Up to 50
                watchlists × 100 stocks, unlimited price trigger alerts, auto-refresh on reload, and
                everything in Premium.
              </li>
            </ul>
          </div>
        ),
      },
      {
        q: "What do I get during the 15-day free trial?",
        a: "During your trial, you unlock Pro access: multiple watchlists, column customization, real-time price updates, Smart Alerts, and mobile swipe gestures with Undo. The weekly AI summary starts with a paid Pro plan. Premium features like the stock detail sheet, price triggers, event tags, notes, sharing, and portfolio analytics remain exclusive to Premium subscribers.",
      },
      {
        q: "What's included in the Pro plan?",
        plan: "Pro",
        a: "Pro includes up to 5 watchlists with 20 stocks each, real-time NSE and BSE price updates, column visibility customization, Smart Alerts, mobile swipe gestures with Undo, the Favourites page, and the weekly AI summary with AI model preferences.",
      },
      {
        q: "What's included in the Premium plan?",
        plan: "Premium",
        a: "Premium adds to Pro: the interactive stock detail sheet, advanced filters, price trigger alerts with email notifications, event tagging & tracking, personal notes on every stock, export as image or PDF, shareable watchlist links, the monthly activity report, and the Portfolio Dashboard with real-time P&L tracking, sector allocation charts, and diversity scoring.",
      },
      {
        q: "What does Premium Plus add?",
        plan: "Premium Plus",
        a: "Premium Plus raises the limits to 50 watchlists with 100 stocks each, removes the cap on price trigger alerts, and adds auto-refresh of prices on reload, which you can switch on in your Profile. It includes everything in Premium.",
      },
      {
        q: "Can I cancel my subscription anytime?",
        a: "Yes, you can cancel at any time. You'll retain access to all paid features until the end of your current billing period.",
      },
    ],
  },
  {
    id: "features",
    title: "Features",
    items: [
      {
        q: "Which stock exchanges are supported?",
        a: "EquityIQ tracks stocks listed on NSE (National Stock Exchange) and BSE (Bombay Stock Exchange), covering 7,500+ Indian equities including SME and small-cap stocks.",
      },
      {
        q: "What are Smart Alerts?",
        plan: "Pro",
        a: "Smart Alerts scan your watchlist during live market hours for meaningful events, strict session-high and session-low breaks, and unusual volume-flow spikes. Each event fires once per day per ticker with built-in cooldowns, so the same event is not repeated. Email digests respect the Email Opt-In toggle in your Profile. Smart Alerts are included with Pro, Premium, and Premium Plus plans.",
      },
      {
        q: "How do price triggers work?",
        plan: "Premium",
        a: "Set a target price on any stock. When the market price crosses your threshold, you receive an email notification. Email notifications respect the Email Opt-In toggle in your Profile. Price triggers are included with Premium and Premium Plus plans.",
      },
      {
        q: "Is there an option available to filter stocks?",
        plan: "Premium",
        a: "Yes. Premium and Premium Plus subscribers get advanced filtering with min/max range controls on Price, Volume, Market Cap, and P/E ratio, directly from the watchlist column headers. Combine filters to narrow down to exactly the setups you want. Filtering by data completeness is available on every tier.",
      },
      {
        q: "Does the portfolio dashboard update in real time?",
        plan: "Premium",
        a: "The Portfolio Dashboard includes a 'Refresh All' button that fetches live prices and re-enriches sector data for all your holdings instantly. You get updated P&L figures, sector allocation recalculation, and diversity score adjustments.",
      },
      {
        q: "What is the monthly activity report?",
        plan: "Premium",
        a: "An optional monthly email that summarizes your watchlist activity, triggered alerts, and portfolio changes. It has its own toggle in your Profile and is included with Premium and Premium Plus plans.",
      },
      {
        q: "Does EquityIQ work on mobile?",
        a: "Yes, EquityIQ is a mobile-first PWA that works on any device. Open it in your phone's browser and tap 'Add to Home Screen' to install it like a native app, with offline support and fast loads. On mobile, swipe left on any card to remove it (with a 5-second Undo), and swipe right to set a price trigger.",
      },
    ],
  },
  {
    id: "ai",
    title: "Weekly AI summary",
    items: [
      {
        q: "What is the weekly AI summary?",
        plan: "Pro",
        a: "A short, plain-language explanation of what changed in your portfolio and saved market data this week. It appears on your dashboard and is based only on your saved portfolio activity and saved stock and index prices. It is included with paid Pro, Premium, and Premium Plus plans.",
      },
      {
        q: "When is a summary prepared?",
        plan: "Pro",
        a: "Only when you press Generate summary. Nothing is prepared automatically when you open the dashboard, and a saved summary for the week is shown again without being prepared a second time.",
      },
      {
        q: "Does the AI give investment advice or suggestions?",
        plan: "Pro",
        a: "No. The summary explains what changed and why the numbers moved. It does not recommend buying, selling, or holding any stock, and it is not investment advice.",
      },
      {
        q: "What are portfolio insights?",
        plan: "Pro",
        a: "Short, labeled observations shown beside the weekly summary, such as the largest price effect, the largest holding, and the week's recorded activity. Each one shows the evidence behind it. They are calculated by the app from recorded figures, not written by an AI model, and they never include buy or sell advice.",
      },
      {
        q: "How is my data used for the AI summary?",
        plan: "Pro",
        a: "Only when you press Generate summary, and only to prepare your own summary. The AI model receives plain market symbols, quantities, prices, and dates. Your name, email address, and notes are never sent. Weekly snapshots and the saved summary are encrypted separately for each account in the app's cloud database, and are not kept in your browser or on any team member's personal device. The Data and privacy section of the documentation has the details.",
      },
      {
        q: "Can I choose which AI model is used?",
        plan: "Pro",
        a: "Yes. In your Profile, under AI models, you can pick a Low, Medium, or High effort level, add one custom model, and check which models are currently working. If a model is unavailable, the next one is used automatically, and if none respond you can simply try again.",
      },
    ],
  },
  {
    id: "account",
    title: "Account and data",
    items: [
      {
        q: "Is my data safe?",
        a: "Yes. Your watchlists, notes, custom columns and price triggers are encrypted before they are stored. Your data is never shared with third parties.",
      },
    ],
  },
];

const FAQ = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="fixed top-0 inset-x-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-3 sm:px-4 h-14 sm:h-16">
          <button onClick={() => navigate("/")} className="flex items-center gap-2" aria-label="Back to home">
            <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
            <span className="text-base sm:text-lg font-bold tracking-tight">
              Equity<span className="text-primary">IQ</span>
            </span>
          </button>
          <div className="flex items-center gap-1 sm:gap-3">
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

      <section className="pt-24 sm:pt-32 pb-14 sm:pb-20 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8 sm:mb-10">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight">Frequently Asked Questions</h1>
          </div>

          <nav aria-label="FAQ topics" className="mb-10 flex flex-wrap justify-center gap-2">
            {FAQ_GROUPS.map((group) => (
              <a
                key={group.id}
                href={`#${group.id}`}
                className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
              >
                {group.title}
              </a>
            ))}
          </nav>

          <div className="space-y-10 sm:space-y-12">
            {FAQ_GROUPS.map((group) => (
              <section key={group.id} id={group.id} aria-labelledby={`${group.id}-heading`} className="scroll-mt-24">
                <h2
                  id={`${group.id}-heading`}
                  className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                >
                  {group.title}
                </h2>
                <Accordion type="single" collapsible className="rounded-xl border border-border bg-card/40 divide-y divide-border">
                  {group.items.map((faq, i) => (
                    <AccordionItem key={faq.q} value={`${group.id}-${i}`} className="border-b-0 px-4 sm:px-5">
                      <AccordionTrigger className="gap-3 text-left text-sm font-medium hover:no-underline py-4">
                        <span className="flex flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
                          {faq.q}
                          {faq.plan && (
                            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                              {faq.plan}
                            </span>
                          )}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line pb-4 max-w-2xl">
                        {faq.richAnswer || faq.a}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </section>
            ))}
          </div>

          <div className="mt-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-border pt-8">
            <p className="text-sm text-muted-foreground">Question not answered here? Send us the details.</p>
            <Button variant="outline" onClick={() => navigate("/support")}>
              Contact support <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default FAQ;
