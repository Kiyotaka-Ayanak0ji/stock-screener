-- Portfolio activity records contain identifiers and event metadata only.
-- Financial snapshots and summaries are AES-GCM encrypted by the server.
CREATE TABLE public.portfolio_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  holding_id uuid NOT NULL,
  operation text NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portfolio_activity TO service_role;
ALTER TABLE public.portfolio_activity ENABLE ROW LEVEL SECURITY;
CREATE INDEX portfolio_activity_user_time_idx ON public.portfolio_activity(user_id, occurred_at);

CREATE TABLE public.portfolio_weekly_snapshots (
  user_id uuid NOT NULL,
  snapshot_day date NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  encrypted_payload text NOT NULL,
  PRIMARY KEY (user_id, snapshot_day)
);
GRANT ALL ON public.portfolio_weekly_snapshots TO service_role;
ALTER TABLE public.portfolio_weekly_snapshots ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.portfolio_weekly_summaries (
  user_id uuid NOT NULL,
  week_start date NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed', 'unknown')),
  encrypted_payload text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_start)
);
GRANT ALL ON public.portfolio_weekly_summaries TO service_role;
ALTER TABLE public.portfolio_weekly_summaries ENABLE ROW LEVEL SECURITY;

-- No browser grants or policies: only the authenticated server can read these tables.
CREATE FUNCTION public.capture_portfolio_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (OLD.ticker, OLD.exchange, OLD.quantity, OLD.buy_price, OLD.buy_date)
    IS NOT DISTINCT FROM (NEW.ticker, NEW.exchange, NEW.quantity, NEW.buy_price, NEW.buy_date) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.portfolio_activity(user_id, holding_id, operation) VALUES (OLD.user_id, OLD.id, TG_OP);
    RETURN OLD;
  END IF;
  INSERT INTO public.portfolio_activity(user_id, holding_id, operation) VALUES (NEW.user_id, NEW.id, TG_OP);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.capture_portfolio_activity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_portfolio_activity() TO service_role;
CREATE TRIGGER weekly_portfolio_activity AFTER INSERT OR UPDATE OR DELETE ON public.portfolio_holdings
FOR EACH ROW EXECUTE FUNCTION public.capture_portfolio_activity();
