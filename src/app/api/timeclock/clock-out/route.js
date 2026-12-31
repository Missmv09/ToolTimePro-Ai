import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authenticateRequest } from '@/lib/server-auth';
import { closeAndCheckEntry, loadEntry, RunnerError } from '@/lib/shift-compliance-runner';

export const dynamic = 'force-dynamic';

/**
 * POST /api/timeclock/clock-out/
 *
 * Body: { timeEntryId, location?, photoUrl?, attestation? }
 *   attestation: { signature?, missedMealBreak?, missedMealReason?, missedRestBreak?,
 *                  missedRestReason?, firstMealWaived?, secondMealWaived? }
 *
 * Closes the shift server-side: ends any open break, stores worked hours and
 * unpaid meal minutes, runs meal/rest/overtime detection in the company's time
 * zone and writes compliance_alerts with the service role. The caller must own
 * the entry, or be an owner/admin of the entry's company.
 *
 * Retrying after a dropped response is safe: an entry already closed and
 * checked returns 200 with alreadyProcessed; one closed but not yet checked is
 * checked now.
 */

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function cleanLocation(loc) {
  if (!loc || typeof loc !== 'object') return null;
  const lat = Number(loc.lat);
  const lng = Number(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const out = { lat, lng };
  if (Number.isFinite(Number(loc.accuracy))) out.accuracy = Number(loc.accuracy);
  if (typeof loc.timestamp === 'string') out.timestamp = loc.timestamp.slice(0, 40);
  return out;
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const auth = await authenticateRequest(request, body?.access_token);
  if (auth.error) return auth.error;
  const { user } = auth;

  const timeEntryId = typeof body?.timeEntryId === 'string' ? body.timeEntryId : null;
  if (!timeEntryId) return NextResponse.json({ error: 'timeEntryId is required' }, { status: 400 });

  const supabase = getAdmin();
  if (!supabase) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

  const { data: entry, error: entryError } = await loadEntry(supabase, timeEntryId);
  if (entryError) {
    console.error('[clock-out] load entry:', entryError.message);
    return NextResponse.json({ error: 'Failed to load time entry' }, { status: 500 });
  }
  if (!entry) return NextResponse.json({ error: 'Time entry not found' }, { status: 404 });

  if (entry.user_id !== user.id) {
    const { data: caller, error: callerError } = await supabase
      .from('users').select('company_id, role').eq('id', user.id).maybeSingle();
    if (callerError) {
      console.error('[clock-out] load caller:', callerError.message);
      return NextResponse.json({ error: 'Failed to verify access' }, { status: 500 });
    }
    const allowed = caller && caller.company_id === entry.company_id
      && ['owner', 'admin'].includes(caller.role);
    // 404 rather than 403 so entry ids from other companies are not confirmable.
    if (!allowed) return NextResponse.json({ error: 'Time entry not found' }, { status: entry.company_id === caller?.company_id ? 403 : 404 });
  }

  try {
    const out = await closeAndCheckEntry(supabase, {
      entryId: entry.id,
      entry,
      close: true,
      location: cleanLocation(body.location),
      photoUrl: typeof body.photoUrl === 'string' ? body.photoUrl.slice(0, 2000) : null,
      attestation: body.attestation && typeof body.attestation === 'object' ? body.attestation : null,
    });
    return NextResponse.json({
      success: true,
      alreadyProcessed: out.alreadyProcessed,
      // true = shift closed but alerts not written (database behind the migration).
      complianceDeferred: Boolean(out.deferred),
      entry: {
        id: out.entry.id,
        clock_out: out.entry.clock_out,
        total_hours: out.entry.total_hours ?? null,
        break_minutes: out.entry.break_minutes ?? null,
        missed_meal_break: out.entry.missed_meal_break ?? false,
        missed_rest_break: out.entry.missed_rest_break ?? false,
      },
      violations: out.result ? out.result.violations : [],
      workday: out.result ? out.result.workday : null,
      alertsCreated: out.alertsCreated,
    });
  } catch (err) {
    const status = err instanceof RunnerError ? err.status : 500;
    console.error('[clock-out]', entry.id, err?.message || err);
    return NextResponse.json(
      { error: status === 500 ? 'Clock-out failed. Please try again.' : err.message },
      { status },
    );
  }
}
