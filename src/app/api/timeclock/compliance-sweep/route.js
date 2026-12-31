import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authorizeCronRequest } from '@/lib/cron-auth';
import { sweepShiftCompliance } from '@/lib/shift-compliance-runner';

export const dynamic = 'force-dynamic';

/**
 * GET /api/timeclock/compliance-sweep/ — cron (schedule in netlify.toml).
 *
 * Safety net behind POST /api/timeclock/clock-out: runs meal/rest/overtime
 * detection for entries closed in the last ~day that have no
 * compliance_checked_at marker, and raises a shift_open_too_long alert for
 * shifts open more than 16 hours. Idempotent; returns 500 if any entry failed.
 */

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function GET(request) {
  const auth = authorizeCronRequest(request);
  if (!auth.ok) {
    console.error(`[compliance-sweep] unauthorized: ${auth.reason}`);
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const supabase = getAdmin();
  if (!supabase) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

  try {
    const results = await sweepShiftCompliance(supabase);
    if (results.failed > 0) {
      console.error('[compliance-sweep] failures:', results.errors.join(' | '));
      return NextResponse.json({ success: false, results }, { status: 500 });
    }
    return NextResponse.json({ success: true, results });
  } catch (err) {
    console.error('[compliance-sweep]', err?.message || err);
    return NextResponse.json({ success: false, error: err?.message || 'Sweep failed' }, { status: 500 });
  }
}
