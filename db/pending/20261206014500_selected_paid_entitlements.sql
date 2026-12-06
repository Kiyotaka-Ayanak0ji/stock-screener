CREATE OR REPLACE FUNCTION public.current_user_has_premium_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_subscriptions
    WHERE user_id = (SELECT auth.uid())
      AND (plan = 'lifetime' OR status = 'lifetime' OR (
        status = 'active' AND (subscription_ends_at IS NULL OR subscription_ends_at > now())
        AND plan IN ('premium_monthly', 'premium_yearly', 'yearly', 'annual', 'premium_plus_monthly', 'premium_plus_yearly')
      ))
  );
$$;
REVOKE ALL ON FUNCTION public.current_user_has_premium_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_has_premium_access() TO authenticated, service_role;

ALTER POLICY "Users can view their own holdings" ON public.portfolio_holdings TO authenticated USING (user_id = (SELECT auth.uid()) AND (SELECT public.current_user_has_premium_access()));
ALTER POLICY "Users can insert their own holdings" ON public.portfolio_holdings TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.current_user_has_premium_access()));
ALTER POLICY "Users can update their own holdings" ON public.portfolio_holdings TO authenticated USING (user_id = (SELECT auth.uid()) AND (SELECT public.current_user_has_premium_access())) WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.current_user_has_premium_access()));

DROP POLICY "Owners can manage their shared watchlists" ON public.shared_watchlists;
CREATE POLICY "Premium owners can create shared watchlists" ON public.shared_watchlists FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()) AND (SELECT public.current_user_has_premium_access()));
CREATE POLICY "Premium owners can update shared watchlists" ON public.shared_watchlists FOR UPDATE TO authenticated USING (owner_id = (SELECT auth.uid()) AND (SELECT public.current_user_has_premium_access())) WITH CHECK (owner_id = (SELECT auth.uid()) AND (SELECT public.current_user_has_premium_access()));
CREATE POLICY "Owners can delete shared watchlists" ON public.shared_watchlists FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.decode_legacy_preference(value text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = public
AS $$
DECLARE
  encoded bytea;
  decoded bytea;
  key_bytes bytea := convert_to('stocktracker_v1', 'UTF8');
  i integer;
BEGIN
  encoded := decode(value, 'base64');
  decoded := encoded;
  IF length(encoded) > 0 THEN
    FOR i IN 0..length(encoded)-1 LOOP
      decoded := set_byte(decoded, i, get_byte(encoded, i) # get_byte(key_bytes, i % length(key_bytes)));
    END LOOP;
  END IF;
  RETURN convert_from(decoded, 'UTF8')::jsonb;
EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'Invalid saved preference' USING ERRCODE = '22023';
END;
$$;
REVOKE ALL ON FUNCTION public.decode_legacy_preference(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decode_legacy_preference(text) TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_saved_price_alert_entitlement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.price_triggers IS NOT DISTINCT FROM OLD.price_triggers THEN RETURN NEW; END IF;
  END IF;
  IF NEW.price_triggers IS NULL OR NEW.price_triggers = '' THEN RETURN NEW; END IF;
  IF public.decode_legacy_preference(NEW.price_triggers) = '{}'::jsonb THEN RETURN NEW; END IF;
  IF NOT public.current_user_has_premium_access() THEN
    RAISE EXCEPTION 'Premium access required for price alerts' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_saved_price_alert_entitlement() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_saved_price_alert_entitlement() TO service_role;
CREATE TRIGGER enforce_saved_price_alert_entitlement BEFORE INSERT OR UPDATE OF price_triggers ON public.user_preferences FOR EACH ROW EXECUTE FUNCTION public.enforce_saved_price_alert_entitlement();

CREATE OR REPLACE FUNCTION public.enforce_watchlist_stock_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  subscription public.user_subscriptions%ROWTYPE;
  ticker_list jsonb;
  max_stocks integer := 20;
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tickers IS NOT DISTINCT FROM OLD.tickers THEN RETURN NEW; END IF;
  END IF;
  SELECT * INTO subscription FROM public.user_subscriptions WHERE user_id = (SELECT auth.uid());
  IF subscription.plan = 'lifetime' OR subscription.status = 'lifetime' THEN
    max_stocks := 100;
  ELSIF subscription.status = 'active' AND (subscription.subscription_ends_at IS NULL OR subscription.subscription_ends_at > now()) THEN
    IF subscription.plan IN ('premium_plus_monthly', 'premium_plus_yearly') THEN max_stocks := 100;
    ELSIF subscription.plan IN ('premium_monthly', 'premium_yearly', 'yearly', 'annual') THEN max_stocks := 50;
    END IF;
  END IF;
  ticker_list := public.decode_legacy_preference(NEW.tickers);
  IF jsonb_typeof(ticker_list) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid watchlist stocks' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(ticker_list) > max_stocks THEN
    RAISE EXCEPTION 'Stock limit exceeded for this plan' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_watchlist_stock_limit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_watchlist_stock_limit() TO service_role;
CREATE TRIGGER enforce_watchlist_stock_limit BEFORE INSERT OR UPDATE OF tickers ON public.user_watchlists FOR EACH ROW EXECUTE FUNCTION public.enforce_watchlist_stock_limit();
