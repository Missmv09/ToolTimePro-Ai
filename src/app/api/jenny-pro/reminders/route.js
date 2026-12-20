import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendSMS, SMS_TEMPLATES } from '@/lib/twilio';
import { resolveCustomerLanguage, localeFor } from '@/lib/languages';
import { formatTime, translate } from '@/lib/customer-i18n';

export const dynamic = 'force-dynamic';

let supabaseInstance = null;
function getSupabase() {
  if (!supabaseInstance) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Supabase not configured');
    supabaseInstance = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return supabaseInstance;
}

// "Thu, Mar 5" / "jue, 5 de mar" — a calendar date, so formatted in UTC.
function fmtDate(dateStr, lang) {
  try {
    const d = new Date(dateStr + 'T00:00:00Z');
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(localeFor(lang), {
      weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
    });
  } catch { return dateStr; }
}
// "2:30 PM" / "2:30 p.m."
function fmtTime(timeStr, lang) {
  return formatTime(timeStr ? String(timeStr).slice(0, 5) : '', lang);
}

/**
 * Cron-triggered automation (called by netlify/functions/appointment-reminders-cron):
 *  1. Appointment reminders — texts customers the day before their job.
 *  2. Post-job follow-up — thanks the customer and asks for a review after a job
 *     is marked completed.
 *
 * Only sends to customers who consented to SMS, and exactly once per job
 * (tracked via reminder_sent_at / followup_sent_at). Each is gated by a
 * per-company toggle in jenny_pro_settings.
 *
 * Secured with CRON_SECRET when set.
 */
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get('authorization') || '';
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const supabase = getSupabase();

  // Per-company toggles.
  const settingsMap = new Map();
  try {
    const { data: settings } = await supabase
      .from('jenny_pro_settings')
      .select('company_id, reminders_enabled, review_followup_enabled');
    (settings || []).forEach((s) => settingsMap.set(s.company_id, s));
  } catch {
    // columns may not exist yet — default everything enabled
  }

  // Per-company review links — set by the contractor under Jenny Actions
  // (review_request config). Falls back to the companies.* columns below.
  const reviewLinkMap = new Map();
  try {
    const { data: configs } = await supabase
      .from('jenny_action_configs')
      .select('company_id, config')
      .eq('action_type', 'review_request');
    (configs || []).forEach((c) => {
      if (c.config) {
        reviewLinkMap.set(c.company_id, {
          google: c.config.google_review_link || '',
          yelp: c.config.yelp_review_link || '',
        });
      }
    });
  } catch {
    // table may not exist yet
  }

  let remindersSent = 0;
  let followupsSent = 0;

  // ── 1. Appointment reminders (jobs scheduled for tomorrow) ───────────────
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  const { data: upcoming } = await supabase
    .from('jobs')
    .select('id, title, scheduled_date, scheduled_time_start, company_id, customer:customers(name, phone, sms_consent, preferred_language), company:companies(name, preferred_language)')
    .eq('scheduled_date', tomorrowStr)
    .eq('status', 'scheduled')
    .is('reminder_sent_at', null)
    .limit(500);

  // Dedupe by customer+date so duplicate job records don't trigger multiple
  // reminders for the same appointment — one reminder per customer per day.
  const remindedKeys = new Set();

  for (const job of upcoming || []) {
    const s = settingsMap.get(job.company_id);
    if (s && s.reminders_enabled === false) continue;
    const cust = job.customer;
    if (!cust?.phone || !cust?.sms_consent) continue;

    const key = `${job.company_id}|${cust.phone.replace(/\D/g, '').slice(-10)}|${job.scheduled_date}`;
    if (remindedKeys.has(key)) {
      // Already reminded this customer for this day — mark the dupe as handled
      // so it isn't picked up on a later run, but don't text again.
      await supabase.from('jobs').update({ reminder_sent_at: new Date().toISOString() }).eq('id', job.id);
      continue;
    }

    const lang = resolveCustomerLanguage(cust, job.company);
    const r = await sendSMS({
      to: cust.phone,
      body: SMS_TEMPLATES.bookingReminder({
        customerName: cust.name || translate(lang, 'customerSms.fallback.name'),
        serviceName: job.title || translate(lang, 'customerSms.fallback.service'),
        date: fmtDate(job.scheduled_date, lang),
        time: fmtTime(job.scheduled_time_start, lang),
        companyName: job.company?.name || translate(lang, 'customerSms.fallback.company'),
        lang,
      }),
    });
    if (r.success) {
      remindedKeys.add(key);
      const { error: markErr } = await supabase
        .from('jobs')
        .update({ reminder_sent_at: new Date().toISOString() })
        .eq('id', job.id);
      if (markErr) console.error('[reminders] failed to mark reminder_sent_at:', markErr.message);
      remindersSent++;
    }
  }

  // ── 2. Post-job follow-up + review (completed ~1h–27h ago) ───────────────
  // Window is sized to the daily cron so each completed job is caught once; the
  // followup_sent_at flag is the backstop against any double-send.
  const windowStart = new Date(Date.now() - 27 * 3600 * 1000).toISOString();
  const windowEnd = new Date(Date.now() - 1 * 3600 * 1000).toISOString();

  const { data: done } = await supabase
    .from('jobs')
    .select('id, title, company_id, customer_id, updated_at, customer:customers(name, phone, sms_consent, preferred_language), company:companies(name, google_review_link, yelp_review_link, preferred_language)')
    .eq('status', 'completed')
    .is('followup_sent_at', null)
    .gte('updated_at', windowStart)
    .lte('updated_at', windowEnd)
    .limit(500);

  // The review-request dispatcher (/api/reviews/dispatch, every 15 min) now
  // owns the timed follow-up: it queues a request per completed job and per
  // paid invoice. Any job that already has a review_requests row — pending,
  // sent, or skipped — is its responsibility, so this daily pass only catches
  // jobs nothing else picked up.
  const claimedJobIds = new Set();
  if (done && done.length > 0) {
    try {
      const { data: claimed } = await supabase
        .from('review_requests')
        .select('job_id')
        .in('job_id', done.map((j) => j.id));
      (claimed || []).forEach((r) => { if (r.job_id) claimedJobIds.add(r.job_id); });
    } catch {
      // table may not exist yet
    }
  }

  for (const job of done || []) {
    if (claimedJobIds.has(job.id)) continue;
    const s = settingsMap.get(job.company_id);
    if (s && s.review_followup_enabled === false) continue;
    const cust = job.customer;
    if (!cust?.phone || !cust?.sms_consent) continue;

    const links = reviewLinkMap.get(job.company_id) || {};
    const googleLink = links.google || job.company?.google_review_link || '';
    const yelpLink = links.yelp || job.company?.yelp_review_link || '';
    const reviewLink = googleLink || yelpLink || '';
    const reviewPlatform = googleLink ? 'google' : (yelpLink ? 'yelp' : 'none');

    const lang = resolveCustomerLanguage(cust, job.company);
    const r = await sendSMS({
      to: cust.phone,
      body: SMS_TEMPLATES.jobComplete({
        customerName: cust.name || translate(lang, 'customerSms.fallback.name'),
        companyName: job.company?.name || translate(lang, 'customerSms.fallback.company'),
        reviewLink: reviewLink || undefined,
        lang,
      }),
    });
    if (r.success) {
      await supabase.from('jobs').update({ followup_sent_at: new Date().toISOString() }).eq('id', job.id);
      try {
        await supabase.from('review_requests').insert({
          company_id: job.company_id,
          job_id: job.id,
          customer_id: job.customer_id,
          customer_name: cust.name,
          customer_phone: cust.phone,
          review_link: reviewLink || null,
          review_platform: reviewPlatform,
          status: 'sent',
          channel: 'sms',
          sent_at: new Date().toISOString(),
        });
      } catch {
        // review_requests logging is best-effort
      }
      followupsSent++;
    }
  }

  return NextResponse.json({ success: true, remindersSent, followupsSent });
}
