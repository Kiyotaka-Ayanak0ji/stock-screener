import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { WelcomeEmail } from '../_shared/email-templates/welcome.tsx'
import { PriceTriggerDigestEmail } from '../_shared/email-templates/price-trigger-digest.tsx'
import { SmartAlertDigestEmail } from '../_shared/email-templates/smart-alert-digest.tsx'
import { DailySummaryEmail } from '../_shared/email-templates/daily-summary.tsx'
import { MonthlyActivityReportEmail } from '../_shared/email-templates/monthly-activity-report.tsx'
import { SITE_NAME, SITE_URL, SENDER_DOMAIN, FROM_DOMAIN, FROM_HEADER } from '../_shared/site-config.ts'
import { hasPremiumEntitlement } from '../_shared/premiumEntitlement.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}


const EMAIL_TEMPLATES: Record<string, { component: React.ComponentType<any>; subject: (props: any) => string }> = {
  welcome: {
    component: WelcomeEmail,
    subject: () => 'Welcome to EquityIQ! 📈',
  },
  price_trigger_digest: {
    component: PriceTriggerDigestEmail,
    subject: (props: any) =>
      `🔔 ${props.alerts?.length || 1} price trigger${(props.alerts?.length || 1) > 1 ? 's' : ''} hit`,
  },
  smart_alert_digest: {
    component: SmartAlertDigestEmail,
    subject: (props: any) =>
      `⚡ ${props.alerts?.length || 1} smart alert${(props.alerts?.length || 1) > 1 ? 's' : ''} detected`,
  },
  daily_summary: {
    component: DailySummaryEmail,
    subject: (props: any) => `📊 Daily Summary — ${props.date || 'Today'}`,
  },
  monthly_activity_report: {
    component: MonthlyActivityReportEmail,
    subject: (props: any) => `Your EquityIQ activity report, ${props.period || 'last month'}`,
  },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // Accept calls from authenticated users or service role
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const supabaseAuth = createClient(supabaseUrl, supabaseServiceKey)
  const token = authHeader.slice('Bearer '.length).trim()

  // Verify the user's JWT
  const { data: { user }, error: authError } = await supabaseAuth.auth.getUser(token)
  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Invalid token' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const { template, props, to } = body

  // Only trusted server-side callers (service role key as bearer token) may
  // choose an arbitrary recipient. Self-service calls from signed-in users are
  // always delivered to their own account email, never to a client-supplied
  // address — otherwise this endpoint becomes an open relay for phishing.
  const isServiceRoleCaller = token === supabaseServiceKey
  const requestedTo = typeof to === 'string' ? to.trim().toLowerCase() : ''
  const ownEmail = (user.email || '').toLowerCase()

  if (!isServiceRoleCaller && requestedTo && requestedTo !== ownEmail) {
    return new Response(JSON.stringify({ error: 'Recipient not allowed' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const recipientEmail = isServiceRoleCaller ? (requestedTo || user.email) : user.email

  if (!template || !EMAIL_TEMPLATES[template]) {
    return new Response(JSON.stringify({ error: `Unknown template: ${template}` }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (!recipientEmail) {
    return new Response(JSON.stringify({ error: 'No recipient email' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // Saved browser preferences cannot authorize delivery of a paid alert.
  if (template === 'price_trigger_digest') {
    const { data: subscription, error: subscriptionError } = await supabaseAuth
      .from('user_subscriptions')
      .select('plan, status, subscription_ends_at')
      .eq('user_id', user.id)
      .maybeSingle()
    if (subscriptionError) {
      return new Response(JSON.stringify({ error: 'Unable to verify subscription' }), {
        status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (!hasPremiumEntitlement(subscription)) {
      return new Response(JSON.stringify({ error: 'Premium access required' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
  }

  // Check suppression list
  const { data: suppressed } = await supabaseAuth
    .from('suppressed_emails')
    .select('id')
    .eq('email', recipientEmail)
    .maybeSingle()

  if (suppressed) {
    return new Response(JSON.stringify({ skipped: true, reason: 'suppressed' }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // Opt-in gating.
  // `monthly_activity_report` is governed by its own independent flag
  // (`monthly_report_opt_in`) and is NOT affected by the general email switch.
  // Every other non-critical template respects `email_opt_in`.
  const NON_CRITICAL_TEMPLATES = ['price_trigger_digest', 'smart_alert_digest', 'daily_summary']
  const INDEPENDENT_TEMPLATES: Record<string, string> = { monthly_activity_report: 'monthly_report_opt_in' }
  const prefColumn = INDEPENDENT_TEMPLATES[template] ?? (NON_CRITICAL_TEMPLATES.includes(template) ? 'email_opt_in' : null)
  if (prefColumn) {
    // Find the user by email and check the relevant preference
    const { data: authUsers } = await supabaseAuth.auth.admin.listUsers()
    const matchingUser = authUsers?.users?.find((u: any) => u.email === recipientEmail)
    if (matchingUser) {
      const { data: profileData } = await supabaseAuth
        .from('profiles')
        .select(prefColumn)
        .eq('user_id', matchingUser.id)
        .maybeSingle()
      if (profileData && (profileData as Record<string, unknown>)[prefColumn] === false) {
        return new Response(JSON.stringify({ skipped: true, reason: 'opted_out' }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }
  }

  const { component: EmailComponent, subject: getSubject } = EMAIL_TEMPLATES[template]
  const templateProps = { ...props, siteUrl: SITE_URL }

  const html = await renderAsync(React.createElement(EmailComponent, templateProps))
  const text = await renderAsync(React.createElement(EmailComponent, templateProps), { plainText: true })
  const subject = getSubject(templateProps)

  const messageId = crypto.randomUUID()

  // Get or create unsubscribe token for this recipient
  let unsubscribeToken: string | null = null
  const { data: existingToken } = await supabaseAuth
    .from('email_unsubscribe_tokens')
    .select('token')
    .eq('email', recipientEmail)
    .maybeSingle()

  if (existingToken) {
    unsubscribeToken = existingToken.token
  } else {
    const newToken = crypto.randomUUID()
    const { error: tokenError } = await supabaseAuth
      .from('email_unsubscribe_tokens')
      .insert({ email: recipientEmail, token: newToken })
    if (!tokenError) {
      unsubscribeToken = newToken
    }
  }

  // Log pending
  await supabaseAuth.from('email_send_log').insert({
    message_id: messageId,
    template_name: template,
    recipient_email: recipientEmail,
    status: 'pending',
  })

  const idempotencyKey = body.idempotencyKey || `${template}-${messageId}`

  // Enqueue for async sending
  const { error: enqueueError } = await supabaseAuth.rpc('enqueue_email', {
    queue_name: 'transactional_emails',
    payload: {
      message_id: messageId,
      to: recipientEmail,
      from: FROM_HEADER,
      sender_domain: SENDER_DOMAIN,
      subject,
      html,
      text,
      purpose: 'transactional',
      label: template,
      idempotency_key: idempotencyKey,
      unsubscribe_token: unsubscribeToken,
      queued_at: new Date().toISOString(),
    },
  })

  if (enqueueError) {
    console.error('Failed to enqueue transactional email', { error: enqueueError, template })
    return new Response(JSON.stringify({ error: 'Failed to enqueue email' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ success: true, messageId }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
