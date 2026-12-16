import { useState } from "react";
import { useNavigate } from "react-router-dom";
import DemoModal from "@/components/DemoModal";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  ArrowRight,
  Bell,
  Eye,
  Layers,
  Lock,
  Shield,
  Smartphone,
  TrendingUp,
  Check,
  Crown,
  Tag,
  SlidersHorizontal,
  Share2,
  X,
  Briefcase,
  Filter,
  Sparkles,
  Hand,
  Zap,
  Star,
  Compass,
  Mail,
  FileText,
} from "lucide-react";

const FEATURES = [
  {
    icon: TrendingUp,
    title: "Real-Time Price Tracking",
    description:
      "Live price updates, change percentages, and volume data across NSE, BSE, and SME stocks.",
  },
  {
    icon: Shield,
    title: "Automatic Data Verification",
    description:
      "Cross-checked once per session against Yahoo Finance, Groww, and Screener to keep prices, volume, market cap, and P/E accurate.",
  },
  {
    icon: Bell,
    title: "Custom Price Triggers",
    description:
      "Set upper and lower price alerts on any stock and receive an email when your threshold is crossed.",
    badge: "Premium",
  },
  {
    icon: Tag,
    title: "Event Tagging & Labels",
    description:
      "Label stocks with custom tags such as 'Earnings Soon' or 'Long-term Hold' and filter your watchlist by tag.",
    badge: "Premium",
  },
  {
    icon: Layers,
    title: "Multiple Watchlists",
    description:
      "Organize stocks into separate watchlists for different strategies or sectors.",
    badge: "Pro",
  },
  {
    icon: SlidersHorizontal,
    title: "Custom Columns & Notes",
    description:
      "Attach personal notes to any stock and toggle which data columns appear in your table.",
    badge: "Premium",
  },
  {
    icon: Hand,
    title: "Mobile Swipe Gestures",
    description:
      "Swipe left to remove a stock (with 5-second Undo) or swipe right to set a price trigger.",
  },
  {
    icon: Share2,
    title: "Share & Export",
    description:
      "Share a read-only watchlist link or export your table as an image or PDF.",
    badge: "Premium",
  },
  {
    icon: Sparkles,
    title: "Smart Alerts",
    description:
      "Detects session high/low breaks and volume spikes during market hours, with per-day deduplication and cooldowns.",
    badge: "Pro",
  },
  {
    icon: Filter,
    title: "Advanced Filters",
    description:
      "Filter your watchlist by Price, Volume, Market Cap, P/E ratio, and data completeness.",
    badge: "Premium",
  },
  {
    icon: Briefcase,
    title: "Portfolio Dashboard",
    description: "Track holdings with buy price, quantity, sector allocation, and live P&L.",
    badge: "Premium",
  },
  {
    icon: FileText,
    title: "Weekly AI Summary",
    description:
      "A plain-language explanation of what changed in your portfolio and saved market data this week, with evidence-based insights beside it. Prepared only when you ask, with no buy or sell advice.",
    badge: "Pro",
  },
  {
    icon: Zap,
    title: "Auto-Refresh on Reload",
    description:
      "Fetch live prices immediately on page reload and watchlist switches, toggled from Profile.",
    badge: "Premium Plus",
  },
  {
    icon: Star,
    title: "Favourites",
    description:
      "Star key stocks for a dedicated Favourites list with live prices that refresh every 5 seconds.",
  },
  {
    icon: Compass,
    title: "Guided Onboarding",
    description:
      "Interactive walkthrough for watchlists, filters, and favourites, replayable any time from Profile.",
  },
  {
    icon: Mail,
    title: "Monthly Activity Report",
    description:
      "Optional monthly email summarizing watchlist activity, triggered alerts, and portfolio changes.",
    badge: "Premium",
  },
  {
    icon: Lock,
    title: "Google Sign-In & Account Security",
    description:
      "Sign in with Google or email, manage linked providers in Profile, and keep personal watchlist data encrypted.",
  },
  {
    icon: Smartphone,
    title: "Mobile PWA  (Install to home screen)",
    description:
      "Install EquityIQ to your home screen for fast loads and offline access to last-known prices.",
  },
];

import {
  PRO_FEATURES,
  PRO_LOCKED,
  PREMIUM_EXTRAS,
  PREMIUM_PLUS_EXTRAS,
  GUEST_FEATURES,
  GUEST_LOCKED,
} from "@/lib/planFeatures";

const Landing = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* Nav */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-3 sm:px-4 h-14 sm:h-16">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
            <span className="text-base sm:text-lg font-bold tracking-tight">
              Equity<span className="text-primary">IQ</span>
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })}
            >
              Features
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
            >
              Pricing
            </Button>
            <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => navigate("/docs")}>
              Documentation
            </Button>
            <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => navigate("/faq")}>
              FAQ
            </Button>
            <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => navigate("/support")}>
              Support
            </Button>
            {user ? (
              <Button onClick={() => navigate("/dashboard")} size="sm" className="text-xs sm:text-sm">
                Dashboard <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => navigate("/auth")} className="hidden sm:inline-flex">
                  Sign In
                </Button>
                <Button size="sm" onClick={() => navigate("/auth")} className="text-xs sm:text-sm">
                  Get Started <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 ml-1" />
                </Button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-24 sm:pt-32 md:pt-36 pb-16 sm:pb-20 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-3xl leading-[1.12] sm:text-5xl md:text-6xl font-bold tracking-tight">
            Indian equities, tracked in one workspace.
          </h1>

          <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Watchlists, live NSE &amp; BSE prices, price triggers, fundamentals, and portfolio tracking across 7,500+ tickers.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-sm sm:max-w-none mx-auto">
            <Button
              size="lg"
              className="w-full sm:w-auto px-7 text-sm sm:text-base"
              onClick={() => navigate(user ? "/dashboard" : "/auth")}
            >
              {user ? "Open Dashboard" : "Get Started"} <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="w-full sm:w-auto px-7 text-sm sm:text-base"
              onClick={() => setDemoOpen(true)}
            >
              <Eye className="h-4 w-4 mr-2" /> Interactive Demo
            </Button>
          </div>
        </div>
      </section>

      {/* Features Grid - Tabbed by Plan */}
      <section id="features" className="py-12 sm:py-16 px-4 sm:px-6 border-t border-border bg-muted/30">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-6 sm:mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Capabilities</h2>
            <p className="mt-2 text-sm text-muted-foreground max-w-xl mx-auto px-2">
              Filter by plan to see what is included at each tier.
            </p>
          </div>

          <Tabs defaultValue="all" className="w-full">
            <TabsList className="mx-auto mb-6 grid grid-cols-5 w-full max-w-2xl h-auto p-1">
              <TabsTrigger value="all" className="text-[11px] sm:text-sm px-1 sm:px-3 py-1.5">
                All
              </TabsTrigger>
              <TabsTrigger value="free" className="text-[11px] sm:text-sm px-1 sm:px-3 py-1.5">
                Free
              </TabsTrigger>
              <TabsTrigger value="pro" className="text-[11px] sm:text-sm px-1 sm:px-3 py-1.5">
                Pro
              </TabsTrigger>
              <TabsTrigger value="premium" className="text-[11px] sm:text-sm px-1 sm:px-3 py-1.5">
                Premium
              </TabsTrigger>
              <TabsTrigger value="premium_plus" className="text-[10px] sm:text-sm px-1 sm:px-3 py-1.5 leading-tight">
                Premium+
              </TabsTrigger>
            </TabsList>

            {(["all", "free", "pro", "premium", "premium_plus"] as const).map((tab) => {
              const tierRank: Record<string, number> = { Pro: 1, Premium: 2, "Premium Plus": 3 };
              const filtered = FEATURES.filter((f) => {
                const badge = (f as any).badge as string | undefined;
                const featureRank = badge ? (tierRank[badge] ?? 0) : 0;
                if (tab === "all") return true;
                if (tab === "free") return !badge;
                if (tab === "pro") return featureRank <= 1;
                if (tab === "premium") return featureRank <= 2;
                if (tab === "premium_plus") return true;
                return true;
              });
              return (
                <TabsContent key={tab} value={tab} className="mt-0">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {filtered.map((f) => (
                      <Card key={f.title} className="h-full border-border hover:border-primary/40 transition-colors relative">
                        {(f as any).badge && (
                          <Badge className="absolute top-2 right-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 border-0 text-[9px]">
                            <Crown className="h-2 w-2 mr-0.5" />
                            {(f as any).badge}
                          </Badge>
                        )}
                        <CardContent className="p-3 sm:p-4">
                          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center mb-2">
                            <f.icon className="h-4 w-4 text-primary" />
                          </div>
                          <h3 className="font-semibold text-sm mb-1">{f.title}</h3>
                          <p className="text-[11px] text-muted-foreground leading-snug">{f.description}</p>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                  {filtered.length === 0 && (
                    <p className="text-center text-sm text-muted-foreground py-8">No features in this category.</p>
                  )}
                </TabsContent>
              );
            })}
          </Tabs>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-14 sm:py-20 px-4 sm:px-6 border-t border-border">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10 sm:mb-14">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Plans</h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground px-2">
              Monthly and yearly options across four tiers.
            </p>

            {/* Billing Cycle Toggle */}
            <div className="flex items-center justify-center gap-1 mt-6 bg-muted rounded-full p-1 w-fit mx-auto">
              <button
                onClick={() => setBillingCycle("monthly")}
                className={`px-5 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  billingCycle === "monthly"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Monthly
              </button>
              <button
                onClick={() => setBillingCycle("yearly")}
                className={`px-5 py-1.5 rounded-full text-sm font-medium transition-colors flex items-center gap-1.5 ${
                  billingCycle === "yearly"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Yearly
                <Badge
                  variant="secondary"
                  className="text-[10px] px-1.5 py-0 bg-primary-foreground/15 text-current border-0"
                >
                  Save 17%
                </Badge>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 max-w-6xl mx-auto">
            {/* Free / Guest */}
            <Card className="border-border">
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg">Guest</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold">Free</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">Limited access</p>
                <ul className="mt-6 space-y-2.5">
                  {GUEST_FEATURES.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      {f}
                    </li>
                  ))}
                  {GUEST_LOCKED.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <X className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full mt-6"
                  variant="outline"
                  onClick={() => navigate("/auth")}
                >
                  Get Started
                </Button>
              </CardContent>
            </Card>

            {/* Pro */}
            <Card className="border-border">
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg">Pro</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold">
                    ${billingCycle === "yearly" ? "50" : "5"}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    /{billingCycle === "yearly" ? "year" : "month"}
                  </span>
                </div>
                {billingCycle === "yearly" ? (
                  <p className="text-xs text-gain mt-1">~$4.17/mo, save $10/year</p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1">
                    or <strong>$50/year</strong> (save 17%)
                  </p>
                )}
                <ul className="mt-6 space-y-2.5">
                  {PRO_FEATURES.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      {f}
                    </li>
                  ))}
                  {PRO_LOCKED.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <X className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full mt-6"
                  variant="outline"
                  onClick={() => navigate("/subscribe")}
                >
                  Get Pro
                </Button>
              </CardContent>
            </Card>

            {/* Premium */}
            <Card className="border-primary ring-1 ring-primary/30">
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg flex items-center gap-1.5">
                  Premium <Crown className="h-4 w-4 text-amber-500" />
                </h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold">
                    ${billingCycle === "yearly" ? "200" : "20"}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    /{billingCycle === "yearly" ? "year" : "month"}
                  </span>
                </div>
                {billingCycle === "yearly" ? (
                  <p className="text-xs text-gain mt-1">~$16.67/mo, save $40/year</p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1">
                    or <strong>$200/year</strong> (save 17%)
                  </p>
                )}
                <ul className="mt-6 space-y-2.5">
                  <li className="flex items-center gap-2 text-sm font-medium">
                    <Check className="h-4 w-4 text-primary shrink-0" />
                    Everything in Pro, plus:
                  </li>
                  {PREMIUM_EXTRAS.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full mt-6"
                  onClick={() => navigate("/subscribe")}
                >
                  Get Premium <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </CardContent>
            </Card>

            {/* Premium Plus */}
            <Card className="border-border">
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg">Premium Plus</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold">
                    ${billingCycle === "yearly" ? "400" : "40"}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    /{billingCycle === "yearly" ? "year" : "month"}
                  </span>
                </div>
                {billingCycle === "yearly" ? (
                  <p className="text-xs text-gain mt-1">~$33.33/mo, save $80/year</p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1">
                    or <strong>$400/year</strong> (save ~17%)
                  </p>
                )}
                <ul className="mt-6 space-y-2.5">
                  <li className="flex items-center gap-2 text-sm font-medium">
                    <Check className="h-4 w-4 text-primary shrink-0" />
                    Everything in Premium, plus:
                  </li>
                  {PREMIUM_PLUS_EXTRAS.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full mt-6"
                  variant="outline"
                  onClick={() => navigate("/subscribe")}
                >
                  Get Premium Plus <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-10 px-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            <span className="font-bold">
              Equity<span className="text-primary">IQ</span>
            </span>
          </div>
          <nav className="flex items-center gap-4 text-xs text-muted-foreground">
            <button onClick={() => navigate("/docs")} className="hover:text-foreground transition-colors">
              Documentation
            </button>
            <button onClick={() => navigate("/faq")} className="hover:text-foreground transition-colors">
              FAQ
            </button>
            <button onClick={() => navigate("/support")} className="hover:text-foreground transition-colors">
              Support
            </button>
          </nav>
          <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} EquityIQ. All rights reserved.</p>
        </div>
      </footer>
      <DemoModal open={demoOpen} onOpenChange={setDemoOpen} />
    </div>
  );
};

export default Landing;
