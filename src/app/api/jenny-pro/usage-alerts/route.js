import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authorizeCronRequest } from '@/lib/cron-auth';
import { findThresholdCrossings } from '@/lib/jenny-usage';
import { sendJennyUsageAlertEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

// Platform admins: the env list plus the platform_admins table. The table is
// optional (it may not exist on a fresh project), so a read error there falls
// back to the env list instead of failing the alert.
async function platformAdminEmails(supabase) {
  const fromEnv = (process.env.PLATFORM_ADMIN_EMAILS || process.env.NEXT_PUBLIC_PLATFORM_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const { data, error } = await supabase.from('platform_admins').select('email');
  if (error) console.error('[jenny-usage] could not read platform_admins:', error.message);
  const fromTable = (data || []).map((r) => String(r.email || '').trim().toLowerCase()).filter(Boolean);

  return Array.from(new Set([...fromEnv, ...fromTable]));
}

/**
 * GET — Cron-triggered, once a day: email platform admins when a company's
 * Jenny conversations for the month passed JENNY_USAGE_ALERT_THRESHOLD
 * (default 150) during the previous UTC day.
 *
 * Internal only. The customer is never notified — Jenny Pro has no usage
 * limit; this exists so the platform owner sees an expensive account early.
 */
export async function GET(request) {
  const auth = authorizeCronRequest(request);
  if (!auth.ok) {
    console.error(`[jenny-usage] unauthorized: ${auth.reason}`);
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: 'Server config error' }, { status: 500 });
  }

  try {
    const { period, threshold, crossed, companiesWithUsage } = await findThresholdCrossings(supabase);
    const summary = {
      period,
      threshold,
      companiesWithUsage,
      crossed: crossed.map((c) => ({ companyId: c.companyId, conversations: c.conversations })),
      emailed: 0,
    };

    if (crossed.length === 0) return NextResponse.json(summary);

    const recipients = await platformAdminEmails(supabase);
    if (recipients.length === 0) {
      console.error('[jenny-usage] threshold crossed but no platform admin email is configured');
      return NextResponse.json({ ...summary, error: 'No platform admin email configured' }, { status: 500 });
    }

    try {
      await sendJennyUsageAlertEmail({ to: recipients, period, threshold, rows: crossed });
    } catch (sendError) {
      console.error('[jenny-usage] alert email failed:', sendError.message);
      return NextResponse.json({ ...summary, error: 'Alert email failed' }, { status: 502 });
    }

    return NextResponse.json({ ...summary, emailed: recipients.length });
  } catch (error) {
    console.error('[jenny-usage] failed:', error);
    return NextResponse.json({ error: 'Usage check failed' }, { status: 500 });
  }
}
