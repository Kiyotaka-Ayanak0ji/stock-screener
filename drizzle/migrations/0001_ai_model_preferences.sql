CREATE TABLE public.ai_model_preferences (
  user_id uuid PRIMARY KEY,
  effort text NOT NULL DEFAULT 'high' CHECK (effort IN ('low', 'medium', 'high')),
  custom_model text CHECK (custom_model IS NULL OR char_length(custom_model) <= 120),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ai_model_preferences TO service_role;
ALTER TABLE public.ai_model_preferences ENABLE ROW LEVEL SECURITY;
-- No browser grants or policies: the server validates and saves these settings for the signed-in account.