// Server-side clock-out + compliance detection, shared by
// POST /api/timeclock/clock-out and the scheduled sweep.
//
// Always called with a SERVICE-ROLE client: it closes the entry, closes open
// breaks and writes compliance_alerts, none of which a worker's browser is
// allowed to do once RLS is tightened. Every supabase call's `error` is checked
// and thrown — a swallowed error here means a missed-meal premium nobody sees.

import {
  detectShiftViolations,
  WORKDAY_ALERT_TYPES,
  OPEN_SHIFT_ALERT_HOURS,
} from './shift-compliance';
import { resolveTimezone, localDateKey, workweekStartKey, startOfLocalDay } from './zoned-time';

export class RunnerError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.status = status;
  }
}

function fail(step, error) {
  return new RunnerError(`${step}: ${error?.message || String(error)}`, 500);
}

// Postgres "undefined column" / "no unique constraint matching ON CONFLICT",
// and PostgREST's "column not in schema cache": the database is behind
// supabase/migrations/20261231010000_shift_compliance_detection.sql.
function isSchemaLag(error) {
  return ['42703', '42P10', 'PGRST204'].includes(error?.code);
}

// Columns that migration adds to time_entries.
const NEW_ENTRY_COLUMNS = ['first_meal_waived', 'second_meal_waived', 'compliance_checked_at'];

const LEGACY_ENTRY_COLUMNS = 'id, company_id, user_id, clock_in, clock_out, status';
const ENTRY_COLUMNS = `${LEGACY_ENTRY_COLUMNS}, first_meal_waived, second_meal_waived, compliance_checked_at`;

/** Loads one entry; tolerates a database behind the migration. Returns { data, error }. */
export async function loadEntry(supabase, id) {
  const full = await supabase.from('time_entries').select(ENTRY_COLUMNS).eq('id', id).maybeSingle();
  if (!full.error || !isSchemaLag(full.error)) return full;
  return supabase.from('time_entries').select(LEGACY_ENTRY_COLUMNS).eq('id', id).maybeSingle();
}

/** Maps a detector violation to a compliance_alerts row. */
function alertRow(entry, v) {
  return {
    company_id: entry.company_id,
    user_id: entry.user_id,
    time_entry_id: entry.id,
    alert_type: v.type,
    severity: v.severity,
    title: v.title,
    description: v.description,
    // The sandbox's older table calls the body `message` (NOT NULL there).
    message: v.description,
    hours_worked: v.hours,
    premium_hours: v.premiumHours,
  };
}

const text = (v, max = 1000) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/**
 * Closes (if still open) and runs detection for one time entry.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase service-role client
 * @param {object} opts
 * @param {string} opts.entryId
 * @param {Date} [opts.now]
 * @param {boolean} [opts.close] close the entry if open (clock-out). The sweep passes false.
 * @param {object|null} [opts.location] clock_out_location
 * @param {string|null} [opts.photoUrl]
 * @param {object|null} [opts.attestation] { signature, missedMealBreak, missedMealReason,
 *   missedRestBreak, missedRestReason, firstMealWaived, secondMealWaived }
 * @param {object} [opts.entry] the row, if the caller already loaded it with ENTRY_COLUMNS
 */
export async function closeAndCheckEntry(supabase, opts) {
  const now = opts.now || new Date();
  const nowIso = now.toISOString();
  const attestation = opts.attestation && typeof opts.attestation === 'object' ? opts.attestation : null;

  let entry = opts.entry;
  if (!entry) {
    const { data, error } = await loadEntry(supabase, opts.entryId);
    if (error) throw fail('load time entry', error);
    if (!data) throw new RunnerError('Time entry not found', 404);
    entry = data;
  }

  const closing = !entry.clock_out;
  if (closing && !opts.close) throw new RunnerError('Time entry is still open', 409);
  if (!closing && entry.compliance_checked_at) {
    return { alreadyProcessed: true, deferred: false, entry, result: null, alertsCreated: 0 };
  }
  const clockOut = closing ? nowIso : entry.clock_out;
  if (new Date(clockOut).getTime() < new Date(entry.clock_in).getTime()) {
    throw new RunnerError('Clock-out is before clock-in', 422);
  }

  // A break still open at clock-out ends at clock-out; left open it would stay
  // open forever and the next shift's break lookup would find it.
  const { error: closeBreaksError } = await supabase
    .from('breaks')
    .update({ break_end: clockOut })
    .eq('time_entry_id', entry.id)
    .is('break_end', null);
  if (closeBreaksError) throw fail('close open breaks', closeBreaksError);

  const { data: company, error: companyError } = await supabase
    .from('companies').select('state, timezone').eq('id', entry.company_id).maybeSingle();
  if (companyError) throw fail('load company', companyError);
  const tz = resolveTimezone(company?.timezone);
  const state = company?.state || null;

  // Earlier closed shifts of this worker in the same workweek (company-local).
  const dayKey = localDateKey(entry.clock_in, tz);
  const weekStart = startOfLocalDay(workweekStartKey(dayKey), tz).toISOString();
  const priorQuery = (cols) => supabase
    .from('time_entries')
    .select(cols)
    .eq('user_id', entry.user_id)
    .neq('id', entry.id)
    .not('clock_out', 'is', null)
    .gte('clock_in', weekStart)
    .lt('clock_in', entry.clock_in);
  let { data: priorRows, error: priorError } = await priorQuery(
    'id, clock_in, clock_out, first_meal_waived, second_meal_waived',
  );
  if (priorError && isSchemaLag(priorError)) {
    ({ data: priorRows, error: priorError } = await priorQuery('id, clock_in, clock_out'));
  }
  if (priorError) throw fail('load prior shifts', priorError);
  const prior = priorRows || [];

  const ids = [entry.id, ...prior.map((p) => p.id)];
  const { data: breakRows, error: breaksError } = await supabase
    .from('breaks')
    .select('time_entry_id, break_type, break_start, break_end')
    .in('time_entry_id', ids);
  if (breaksError) throw fail('load breaks', breaksError);
  const breaksFor = (id) => (breakRows || [])
    .filter((b) => b.time_entry_id === id)
    .map((b) => ({ start: b.break_start, end: b.break_end, type: b.break_type }));

  const sameDayPrior = prior.filter((p) => localDateKey(p.clock_in, tz) === dayKey);
  const firstMealWaived = Boolean(attestation?.firstMealWaived) || Boolean(entry.first_meal_waived)
    || sameDayPrior.some((p) => p.first_meal_waived);
  const secondMealWaived = Boolean(attestation?.secondMealWaived) || Boolean(entry.second_meal_waived)
    || sameDayPrior.some((p) => p.second_meal_waived);

  const result = detectShiftViolations({
    shift: { clockIn: entry.clock_in, clockOut, breaks: breaksFor(entry.id) },
    priorShifts: prior.map((p) => ({ clockIn: p.clock_in, clockOut: p.clock_out, breaks: breaksFor(p.id) })),
    state,
    timezone: tz,
    waivers: { firstMeal: firstMealWaived, secondMeal: secondMealWaived },
    attested: {
      missedMeal: Boolean(attestation?.missedMealBreak),
      missedRest: Boolean(attestation?.missedRestBreak),
    },
  });

  // Workday-level alerts already raised on an earlier shift of the same day are
  // not raised again: one meal and one rest premium per workday.
  const types = [...new Set(result.violations.map((v) => v.type))];
  let existing = [];
  if (types.length) {
    const { data: existingRows, error: existingError } = await supabase
      .from('compliance_alerts')
      .select('time_entry_id, alert_type')
      .in('time_entry_id', [entry.id, ...sameDayPrior.map((p) => p.id)])
      .in('alert_type', types);
    if (existingError) throw fail('load existing alerts', existingError);
    existing = existingRows || [];
  }
  const alreadyOnDay = (type) => existing.some((a) => a.alert_type === type
    && (a.time_entry_id === entry.id || WORKDAY_ALERT_TYPES.has(type)));
  const newViolations = result.violations.filter((v) => !alreadyOnDay(v.type));

  const mealTypes = ['meal_break_missed', 'second_meal_break_missed'];
  const mealElsewhere = existing.some((a) => a.time_entry_id !== entry.id && mealTypes.includes(a.alert_type));
  const restElsewhere = existing.some((a) => a.time_entry_id !== entry.id && a.alert_type === 'rest_break_missed');

  const update = {
    break_minutes: Math.round(result.shift.unpaidBreakMinutes),
    total_hours: Math.round((result.shift.workedMinutes / 60) * 100) / 100,
    missed_meal_break: (result.missedMealBreak && !mealElsewhere) || Boolean(attestation?.missedMealBreak),
    missed_rest_break: (result.missedRestBreak && !restElsewhere) || Boolean(attestation?.missedRestBreak),
    first_meal_waived: Boolean(attestation?.firstMealWaived) || Boolean(entry.first_meal_waived),
    second_meal_waived: Boolean(attestation?.secondMealWaived) || Boolean(entry.second_meal_waived),
  };
  if (attestation) {
    update.attestation_completed = true;
    update.attestation_at = nowIso;
    update.attestation_signature = text(attestation.signature, 500);
    update.missed_meal_reason = text(attestation.missedMealReason);
    update.missed_rest_reason = text(attestation.missedRestReason);
  }
  if (closing) {
    update.clock_out = clockOut;
    update.status = 'completed';
    if (opts.location !== undefined) update.clock_out_location = opts.location ?? null;
    if (opts.photoUrl) update.clock_out_photo_url = String(opts.photoUrl);
  }

  let query = supabase.from('time_entries').update(update).eq('id', entry.id);
  // Only the request that actually closes the shift may write clock_out.
  if (closing) query = query.is('clock_out', null);
  let { data: updated, error: updateError } = await query.select('id');
  let schemaLag = false;
  if (updateError && isSchemaLag(updateError)) {
    // Never leave a worker unable to clock out because a migration is late:
    // close the shift with the columns that exist and defer the alerts.
    schemaLag = true;
    const legacy = { ...update };
    for (const c of NEW_ENTRY_COLUMNS) delete legacy[c];
    let retry = supabase.from('time_entries').update(legacy).eq('id', entry.id);
    if (closing) retry = retry.is('clock_out', null);
    ({ data: updated, error: updateError } = await retry.select('id'));
  }
  if (updateError) throw fail('update time entry', updateError);
  if (!updated || updated.length === 0) {
    throw new RunnerError('This shift was already clocked out', 409);
  }

  const deferred = (why) => {
    console.error(`[shift-compliance] ${entry.id}: alerts deferred, database is behind migration 20261231010000 (${why})`);
    return {
      alreadyProcessed: false,
      deferred: true,
      entry: { ...entry, ...update, clock_out: clockOut },
      result,
      alertsCreated: 0,
    };
  };
  if (schemaLag) return deferred('time_entries columns missing');

  if (newViolations.length) {
    const { error: alertError } = await supabase
      .from('compliance_alerts')
      .upsert(newViolations.map((v) => alertRow(entry, v)), {
        onConflict: 'time_entry_id,alert_type',
        ignoreDuplicates: true,
      });
    if (alertError && isSchemaLag(alertError)) return deferred(alertError.message);
    if (alertError) throw fail('insert compliance alerts', alertError);
  }

  // Marker last: if anything above failed, the sweep retries this entry.
  const { error: markError } = await supabase
    .from('time_entries').update({ compliance_checked_at: nowIso }).eq('id', entry.id);
  if (markError && isSchemaLag(markError)) return deferred(markError.message);
  if (markError) throw fail('mark entry checked', markError);

  return {
    alreadyProcessed: false,
    deferred: false,
    entry: { ...entry, ...update, clock_out: clockOut, compliance_checked_at: nowIso },
    result,
    alertsCreated: newViolations.length,
  };
}

/**
 * Safety net, run on a schedule: detection for entries closed recently without
 * a marker (e.g. a clock-out that bypassed the route, or one whose alert insert
 * failed), and an alert for each shift left open more than 16 hours.
 *
 * Returns counts; `failed` > 0 means the caller must report failure.
 */
export async function sweepShiftCompliance(supabase, { now = new Date(), lookbackHours = 26 } = {}) {
  const summary = { checked: 0, failed: 0, openFlagged: 0, errors: [] };

  const since = new Date(now.getTime() - lookbackHours * 3600_000).toISOString();
  const { data: unchecked, error: uncheckedError } = await supabase
    .from('time_entries')
    .select(ENTRY_COLUMNS)
    .is('compliance_checked_at', null)
    .not('clock_out', 'is', null)
    .gte('clock_out', since)
    .order('clock_out', { ascending: true })
    .limit(500);
  if (uncheckedError) throw fail('load unchecked entries', uncheckedError);

  for (const entry of unchecked || []) {
    try {
      const out = await closeAndCheckEntry(supabase, { entryId: entry.id, entry, now, close: false });
      if (out.deferred) {
        summary.failed += 1;
        summary.errors.push(`${entry.id}: database is behind the shift-compliance migration`);
      } else {
        summary.checked += 1;
      }
    } catch (err) {
      summary.failed += 1;
      summary.errors.push(`${entry.id}: ${err.message}`);
    }
  }

  const openBefore = new Date(now.getTime() - OPEN_SHIFT_ALERT_HOURS * 3600_000).toISOString();
  const { data: openRows, error: openError } = await supabase
    .from('time_entries')
    .select('id, company_id, user_id, clock_in')
    .is('clock_out', null)
    .lt('clock_in', openBefore)
    .limit(500);
  if (openError) throw fail('load open shifts', openError);

  const open = openRows || [];
  if (open.length) {
    const rows = open.map((e) => {
      const hours = Math.round(((now.getTime() - new Date(e.clock_in).getTime()) / 3600_000) * 100) / 100;
      const description = `This shift has been open for ${hours} hours. The worker probably forgot to clock out; correct the clock-out time so hours, breaks and overtime are right.`;
      return {
        company_id: e.company_id,
        user_id: e.user_id,
        time_entry_id: e.id,
        alert_type: 'shift_open_too_long',
        severity: 'warning',
        title: `Shift open more than ${OPEN_SHIFT_ALERT_HOURS} hours`,
        description,
        message: description,
        hours_worked: hours,
        premium_hours: 0,
      };
    });
    const { data: inserted, error: insertError } = await supabase
      .from('compliance_alerts')
      .upsert(rows, { onConflict: 'time_entry_id,alert_type', ignoreDuplicates: true })
      .select('id');
    if (insertError) throw fail('flag open shifts', insertError);
    summary.openFlagged = (inserted || []).length;
  }

  return summary;
}
