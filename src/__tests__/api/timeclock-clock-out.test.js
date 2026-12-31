/**
 * @jest-environment node
 */

/**
 * POST /api/timeclock/clock-out and GET /api/timeclock/compliance-sweep.
 *
 * Supabase is replaced by a small in-memory table store that understands the
 * filters these routes use (eq/neq/is/not-is-null/gte/lt/in), update ... select,
 * and upsert with onConflict + ignoreDuplicates — so the tests see what was
 * actually written, not just which methods were called.
 */

// ── In-memory Supabase ────────────────────────────────────────────────────────

let db;
let failures; // { 'table:op': { message } }
const calls = [];

function makeQuery(table) {
  const state = { op: 'select', filters: [], payload: null, options: null, returning: false, limit: null };
  const rows = () => db[table] || (db[table] = []);
  const matches = (r) => state.filters.every((f) => f(r));

  const exec = () => {
    calls.push({ table, op: state.op, payload: state.payload });
    const fail = failures[`${table}:${state.op}`];
    if (fail) {
      if (fail.once) delete failures[`${table}:${state.op}`];
      return { data: null, error: fail };
    }
    if (state.op === 'select') {
      let out = rows().filter(matches).map((r) => ({ ...r }));
      if (state.limit != null) out = out.slice(0, state.limit);
      return { data: out, error: null };
    }
    if (state.op === 'update') {
      const hit = rows().filter(matches);
      hit.forEach((r) => Object.assign(r, state.payload));
      return { data: state.returning ? hit.map((r) => ({ ...r })) : null, error: null };
    }
    if (state.op === 'upsert' || state.op === 'insert') {
      const list = Array.isArray(state.payload) ? state.payload : [state.payload];
      const keys = state.options?.onConflict ? state.options.onConflict.split(',') : null;
      const inserted = [];
      for (const row of list) {
        const dup = keys && rows().some((r) => keys.every((k) => r[k] === row[k] && r[k] != null));
        if (dup) {
          if (state.options?.ignoreDuplicates) continue;
          return { data: null, error: { message: 'duplicate key value violates unique constraint' } };
        }
        const stored = { id: `${table}-${rows().length + 1}`, ...row };
        rows().push(stored);
        inserted.push({ ...stored });
      }
      return { data: state.returning ? inserted : null, error: null };
    }
    throw new Error(`unsupported op ${state.op}`);
  };

  const q = {
    select(cols) { if (state.op === 'select') state.cols = cols; else state.returning = true; return q; },
    update(p) { state.op = 'update'; state.payload = p; return q; },
    upsert(p, o) { state.op = 'upsert'; state.payload = p; state.options = o; return q; },
    insert(p) { state.op = 'insert'; state.payload = p; return q; },
    eq(c, v) { state.filters.push((r) => r[c] === v); return q; },
    neq(c, v) { state.filters.push((r) => r[c] !== v); return q; },
    is(c, v) { state.filters.push((r) => (v === null ? r[c] == null : r[c] === v)); return q; },
    not(c, op, v) {
      if (op !== 'is' || v !== null) throw new Error('unsupported not()');
      state.filters.push((r) => r[c] != null); return q;
    },
    gte(c, v) { state.filters.push((r) => r[c] != null && Date.parse(r[c]) >= Date.parse(v)); return q; },
    lt(c, v) { state.filters.push((r) => r[c] != null && Date.parse(r[c]) < Date.parse(v)); return q; },
    in(c, vs) { state.filters.push((r) => vs.includes(r[c])); return q; },
    order() { return q; },
    limit(n) { state.limit = n; return q; },
    maybeSingle() {
      const res = exec();
      if (res.error) return Promise.resolve(res);
      return Promise.resolve({ data: res.data?.[0] ?? null, error: null });
    },
    then(resolve, reject) { try { resolve(exec()); } catch (e) { reject(e); } },
  };
  return q;
}

const fakeSupabase = { from: (t) => makeQuery(t) };

jest.mock('@supabase/supabase-js', () => ({ createClient: () => fakeSupabase }));

let mockAuthUser = { id: 'worker-1' };
jest.mock('@/lib/server-auth', () => ({
  authenticateRequest: async () => {
    const { NextResponse } = require('next/server');
    if (!mockAuthUser) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
    return { user: mockAuthUser };
  },
}));

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role';
process.env.CRON_SECRET = 'cron-secret';

const { POST } = require('@/app/api/timeclock/clock-out/route');
const { GET: SWEEP } = require('@/app/api/timeclock/compliance-sweep/route');

// ── Fixtures ──────────────────────────────────────────────────────────────────

const HOUR = 3600_000;
// Wed 2026-03-04 08:00 PST
const CLOCK_IN = '2026-03-04T16:00:00.000Z';
const plus = (h) => new Date(Date.parse(CLOCK_IN) + h * HOUR).toISOString();

function seed({ company = { id: 'co-1', state: 'CA', timezone: 'America/Los_Angeles' }, entries, breaks = [] } = {}) {
  db = {
    companies: [company],
    users: [
      { id: 'worker-1', company_id: 'co-1', role: 'worker' },
      { id: 'worker-2', company_id: 'co-1', role: 'worker' },
      { id: 'owner-1', company_id: 'co-1', role: 'owner' },
      { id: 'owner-9', company_id: 'co-9', role: 'owner' },
    ],
    time_entries: entries || [{
      id: 'te-1', company_id: 'co-1', user_id: 'worker-1', clock_in: CLOCK_IN, clock_out: null,
      status: 'active', first_meal_waived: false, second_meal_waived: false, compliance_checked_at: null,
    }],
    breaks,
    compliance_alerts: [],
  };
}

function post(body) {
  return POST(new Request('http://localhost/api/timeclock/clock-out/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  failures = {};
  calls.length = 0;
  mockAuthUser = { id: 'worker-1' };
  jest.useFakeTimers({ now: new Date(plus(6)), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const entry = () => db.time_entries.find((e) => e.id === 'te-1');

// ── Clock-out ─────────────────────────────────────────────────────────────────

describe('POST /api/timeclock/clock-out', () => {
  test('6h shift with no breaks: closes the entry, flags meal + rest, inserts alerts', async () => {
    seed();
    const res = await post({ timeEntryId: 'te-1', location: { lat: 1, lng: 2 } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.alertsCreated).toBe(2);

    const e = entry();
    expect(e.clock_out).toBe(plus(6));
    expect(e.status).toBe('completed');
    expect(e.total_hours).toBe(6);
    expect(e.break_minutes).toBe(0);
    expect(e.missed_meal_break).toBe(true);
    expect(e.missed_rest_break).toBe(true);
    expect(e.clock_out_location).toEqual({ lat: 1, lng: 2 });
    expect(e.compliance_checked_at).toBe(plus(6));

    const types = db.compliance_alerts.map((a) => a.alert_type).sort();
    expect(types).toEqual(['meal_break_missed', 'rest_break_missed']);
    const meal = db.compliance_alerts.find((a) => a.alert_type === 'meal_break_missed');
    expect(meal).toMatchObject({
      company_id: 'co-1', user_id: 'worker-1', time_entry_id: 'te-1', severity: 'violation', premium_hours: 1,
    });
    expect(meal.title).toBeTruthy();
    expect(meal.message).toBe(meal.description);
  });

  test('closes an open meal break at clock-out and deducts qualifying meal time', async () => {
    seed({ breaks: [
      { id: 'b-1', time_entry_id: 'te-1', break_type: 'rest', break_start: plus(1), break_end: plus(1 + 10 / 60) },
      { id: 'b-2', time_entry_id: 'te-1', break_type: 'meal', break_start: plus(5), break_end: null },
    ] });
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(200);
    expect(db.breaks.find((b) => b.id === 'b-2').break_end).toBe(plus(6));
    const e = entry();
    expect(e.break_minutes).toBe(60);
    expect(e.total_hours).toBe(5);
    expect(e.missed_meal_break).toBe(false);
    expect(e.missed_rest_break).toBe(false);
    expect(db.compliance_alerts).toEqual([]);
  });

  test('stores attestation fields and a recorded waiver', async () => {
    seed();
    jest.setSystemTime(new Date(plus(5.5)));
    db.breaks.push({ id: 'b-1', time_entry_id: 'te-1', break_type: 'rest', break_start: plus(2), break_end: plus(2.25) });
    const res = await post({
      timeEntryId: 'te-1',
      attestation: { signature: 'J. Worker', firstMealWaived: true, missedRestBreak: false },
    });
    expect(res.status).toBe(200);
    const e = entry();
    expect(e.attestation_completed).toBe(true);
    expect(e.attestation_signature).toBe('J. Worker');
    expect(e.first_meal_waived).toBe(true);
    expect(e.missed_meal_break).toBe(false);
    expect(db.compliance_alerts.map((a) => a.alert_type)).toEqual(['meal_break_waived']);
    expect(db.compliance_alerts[0].severity).toBe('info');
  });

  test('retry after success is idempotent: no second clock-out, no duplicate alerts', async () => {
    seed();
    await post({ timeEntryId: 'te-1' });
    const before = db.compliance_alerts.length;
    jest.setSystemTime(new Date(plus(7)));
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.alreadyProcessed).toBe(true);
    expect(entry().clock_out).toBe(plus(6));
    expect(db.compliance_alerts.length).toBe(before);
  });

  test('alert insert failure returns 500 and leaves the entry unmarked for the sweep', async () => {
    seed();
    failures['compliance_alerts:upsert'] = { message: 'column "premium_hours" does not exist' };
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(500);
    expect(entry().clock_out).toBe(plus(6));
    expect(entry().compliance_checked_at).toBeNull();

    // The retry (or the sweep) finishes the job without moving clock_out.
    delete failures['compliance_alerts:upsert'];
    jest.setSystemTime(new Date(plus(6.5)));
    const retry = await post({ timeEntryId: 'te-1' });
    expect(retry.status).toBe(200);
    expect(entry().clock_out).toBe(plus(6));
    expect(entry().compliance_checked_at).toBe(plus(6.5));
    expect(db.compliance_alerts.length).toBe(2);
  });

  test('database behind the migration: the shift still closes, alerts are deferred', async () => {
    seed();
    failures['time_entries:update'] = { code: '42703', message: 'column "first_meal_waived" does not exist', once: true };
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.complianceDeferred).toBe(true);
    expect(entry().clock_out).toBe(plus(6));
    expect(entry().total_hours).toBe(6);
    const updates = calls.filter((c) => c.table === 'time_entries' && c.op === 'update');
    expect(updates[1].payload).not.toHaveProperty('first_meal_waived');
    expect(db.compliance_alerts).toEqual([]);
  });

  test('missing unique index (42P10) on the alert upsert defers instead of failing the clock-out', async () => {
    seed();
    failures['compliance_alerts:upsert'] = { code: '42P10', message: 'no unique or exclusion constraint' };
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(200);
    expect((await res.json()).complianceDeferred).toBe(true);
    expect(entry().clock_out).toBe(plus(6));
    expect(entry().compliance_checked_at).toBeNull();
  });

  test('a failed break close aborts before the entry is touched', async () => {
    seed();
    failures['breaks:update'] = { message: 'permission denied' };
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(500);
    expect(entry().clock_out).toBeNull();
  });

  test('a time_entries update error is reported, not swallowed', async () => {
    seed();
    failures['time_entries:update'] = { message: 'boom' };
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(500);
    expect(db.compliance_alerts).toEqual([]);
  });

  test('workday-level alerts are not repeated on a second shift the same day', async () => {
    seed({ entries: [
      { id: 'te-0', company_id: 'co-1', user_id: 'worker-1', clock_in: plus(-4), clock_out: plus(-0.25),
        status: 'completed', compliance_checked_at: plus(-0.25) },
      { id: 'te-1', company_id: 'co-1', user_id: 'worker-1', clock_in: CLOCK_IN, clock_out: null, status: 'active',
        compliance_checked_at: null },
    ] });
    db.compliance_alerts.push({ id: 'a-0', time_entry_id: 'te-0', alert_type: 'rest_break_missed', severity: 'violation' });
    jest.setSystemTime(new Date(plus(2)));
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(200);
    // Day = 3.75 + 2 = 5.75h, 15-min gap is no meal -> meal alert is new;
    // the rest alert already exists on te-0 and is not raised again.
    const mine = db.compliance_alerts.filter((a) => a.time_entry_id === 'te-1').map((a) => a.alert_type);
    expect(mine).toEqual(['meal_break_missed']);
    expect(entry().missed_rest_break).toBe(false);
    expect(entry().missed_meal_break).toBe(true);
  });

  test('uses the company time zone and state (TX: no meal/rest alerts)', async () => {
    seed({ company: { id: 'co-1', state: 'TX', timezone: 'America/Chicago' } });
    jest.setSystemTime(new Date(plus(11)));
    const res = await post({ timeEntryId: 'te-1' });
    expect(res.status).toBe(200);
    expect(db.compliance_alerts).toEqual([]);
    expect(entry().total_hours).toBe(11);
  });

  describe('authorization', () => {
    test('401 without a session', async () => {
      seed();
      mockAuthUser = null;
      const res = await post({ timeEntryId: 'te-1' });
      expect(res.status).toBe(401);
      expect(entry().clock_out).toBeNull();
    });

    test('another worker in the same company cannot clock someone out', async () => {
      seed();
      mockAuthUser = { id: 'worker-2' };
      const res = await post({ timeEntryId: 'te-1' });
      expect(res.status).toBe(403);
      expect(entry().clock_out).toBeNull();
    });

    test('an owner of another company gets 404', async () => {
      seed();
      mockAuthUser = { id: 'owner-9' };
      const res = await post({ timeEntryId: 'te-1' });
      expect(res.status).toBe(404);
      expect(entry().clock_out).toBeNull();
    });

    test('the company owner may clock a worker out', async () => {
      seed();
      mockAuthUser = { id: 'owner-1' };
      const res = await post({ timeEntryId: 'te-1' });
      expect(res.status).toBe(200);
      expect(entry().clock_out).toBe(plus(6));
    });

    test('400 without timeEntryId, 404 for an unknown entry', async () => {
      seed();
      expect((await post({})).status).toBe(400);
      expect((await post({ timeEntryId: 'nope' })).status).toBe(404);
    });
  });
});

// ── Sweep ─────────────────────────────────────────────────────────────────────

function sweep(secret = 'cron-secret') {
  return SWEEP(new Request('http://localhost/api/timeclock/compliance-sweep/', {
    headers: { Authorization: `Bearer ${secret}` },
  }));
}

describe('GET /api/timeclock/compliance-sweep', () => {
  test('rejects a wrong secret', async () => {
    seed();
    expect((await sweep('wrong')).status).toBe(401);
  });

  test('checks entries closed outside the route and is idempotent', async () => {
    seed({ entries: [{
      id: 'te-1', company_id: 'co-1', user_id: 'worker-1', clock_in: CLOCK_IN, clock_out: plus(9),
      status: 'completed', compliance_checked_at: null,
    }] });
    jest.setSystemTime(new Date(plus(10)));
    const res = await sweep();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results.checked).toBe(1);
    expect(entry().compliance_checked_at).toBe(plus(10));
    expect(entry().total_hours).toBe(9);
    expect(entry().clock_out).toBe(plus(9));
    const n = db.compliance_alerts.length;
    expect(db.compliance_alerts.map((a) => a.alert_type)).toEqual(
      expect.arrayContaining(['meal_break_missed', 'rest_break_missed', 'overtime_warning']),
    );

    const again = await (await sweep()).json();
    expect(again.results.checked).toBe(0);
    expect(db.compliance_alerts.length).toBe(n);
  });

  test('flags a shift open more than 16 hours, once', async () => {
    seed();
    jest.setSystemTime(new Date(plus(17)));
    const body = await (await sweep()).json();
    expect(body.results.openFlagged).toBe(1);
    expect(db.compliance_alerts[0]).toMatchObject({ alert_type: 'shift_open_too_long', time_entry_id: 'te-1' });
    expect(entry().clock_out).toBeNull();

    const again = await (await sweep()).json();
    expect(again.results.openFlagged).toBe(0);
    expect(db.compliance_alerts.length).toBe(1);
  });

  test('does not flag a shift open 15 hours', async () => {
    seed();
    jest.setSystemTime(new Date(plus(15)));
    const body = await (await sweep()).json();
    expect(body.results.openFlagged).toBe(0);
  });

  test('returns 500 (not success) when an entry fails', async () => {
    seed({ entries: [{
      id: 'te-1', company_id: 'co-1', user_id: 'worker-1', clock_in: CLOCK_IN, clock_out: plus(6),
      status: 'completed', compliance_checked_at: null,
    }] });
    failures['compliance_alerts:upsert'] = { message: 'boom' };
    jest.setSystemTime(new Date(plus(7)));
    const res = await sweep();
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.results.failed).toBe(1);
  });

  test('returns 500 when the initial query fails', async () => {
    seed();
    failures['time_entries:select'] = { message: 'down' };
    const res = await sweep();
    expect(res.status).toBe(500);
  });
});
