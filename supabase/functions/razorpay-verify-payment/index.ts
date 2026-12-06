import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { crypto } from "https://deno.land/std@0.168.0/crypto/mod.ts";
import { paymentSubscriptionDates } from "../_shared/paymentValidity.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function verifySignature(orderId: string, paymentId: string, signature: string, secret: string): Promise<boolean> {
  const body = `${orderId}|${paymentId}`;
  const key = new TextEncoder().encode(secret);
  const data = new TextEncoder().encode(body);
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, data);
  const hexSig = Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
  return hexSig === signature;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY')!;

    // Verify user with anon key
    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, payment_method, is_test } = await req.json();
    if (typeof razorpay_order_id !== 'string' || !/^order_[A-Za-z0-9]+$/.test(razorpay_order_id) ||
        typeof razorpay_payment_id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(razorpay_payment_id) ||
        typeof razorpay_signature !== 'string' || !/^[a-f0-9]{64}$/.test(razorpay_signature)) {
      return new Response(JSON.stringify({ error: 'Invalid payment details' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const RAZORPAY_KEY_ID = Deno.env.get('RAZORPAY_KEY_ID');
    const RAZORPAY_KEY_SECRET = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
      return new Response(JSON.stringify({ error: 'Razorpay not configured' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Verify payment signature
    const isValid = await verifySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, RAZORPAY_KEY_SECRET);
    if (!isValid) {
      return new Response(JSON.stringify({ error: 'Invalid payment signature' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Never trust plan/amount from the client. Fetch the real order from
    // Razorpay and derive everything from its server-stored notes/amount.
    const orderRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`, {
      headers: { 'Authorization': 'Basic ' + btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`) },
    });
    const order = await orderRes.json();
    if (!orderRes.ok || !order?.id) {
      console.error('Razorpay order lookup failed');
      return new Response(JSON.stringify({ error: 'Order verification failed' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (order.status !== 'paid') {
      return new Response(JSON.stringify({ error: 'Order not paid' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const notes = order.notes || {};
    if (notes.user_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Order does not belong to this user' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const VALID_PLANS = [
      'monthly', 'yearly',
      'premium_monthly', 'premium_yearly',
      'premium_plus_monthly', 'premium_plus_yearly',
    ];
    const plan = String(notes.plan || '');
    if (!VALID_PLANS.includes(plan)) {
      return new Response(JSON.stringify({ error: 'Order plan could not be verified' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const amount_usd = Number(notes.amount_usd) || null;
    const amount_inr = typeof order.amount === 'number' ? order.amount : null;

    // Use service role to update subscription
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    if (is_test) {
      // Test payment - just log success, don't activate subscription
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Test payment verified successfully! Gateway is working.',
        is_test: true 
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const paymentRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`, {
      headers: { 'Authorization': 'Basic ' + btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`) },
    });
    const payment = await paymentRes.json();
    if (!paymentRes.ok || payment.id !== razorpay_payment_id || payment.order_id !== order.id ||
        payment.status !== 'captured' || payment.amount !== order.amount || payment.currency !== order.currency) {
      return new Response(JSON.stringify({ error: 'Payment verification failed' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    // Retries always produce the same end date, including after expiration.
    const { startsAt, endsAt } = paymentSubscriptionDates(payment.created_at, plan);
    const { data: existing, error: existingError } = await adminClient.from('user_subscriptions')
      .select('plan, subscription_starts_at, subscription_ends_at, razorpay_order_id')
      .eq('user_id', user.id).maybeSingle();
    if (existingError) throw existingError;
    if (existing && (existing.razorpay_order_id === order.id ||
        (existing.subscription_starts_at && new Date(existing.subscription_starts_at) >= new Date(startsAt)))) {
      return new Response(JSON.stringify({ success: true, plan: existing.plan, subscription_ends_at: existing.subscription_ends_at }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const { error: upsertError } = await adminClient
      .from('user_subscriptions')
      .upsert({
        user_id: user.id,
        plan,
        status: 'active',
        subscription_starts_at: startsAt,
        subscription_ends_at: endsAt,
        razorpay_payment_id,
        razorpay_order_id,
        payment_method: payment_method || 'razorpay',
        amount_usd,
        amount_inr,
        trial_ends_at: null,
      }, { onConflict: 'user_id' });

    if (upsertError) {
      console.error('Subscription update error:', upsertError);
      return new Response(JSON.stringify({ error: 'Failed to update subscription' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ success: true, plan, subscription_ends_at: endsAt }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error('Error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
