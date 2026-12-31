/**
 * @jest-environment node
 */

/**
 * Compliance Autopilot gating and reliability in /api/jenny-actions:
 * - compliance actions are skipped for companies not entitled to 'compliance'
 * - a failed read is a failure (500), not "nothing to do"
 * - a failed jenny_action_log insert is not counted as acted
 * - cert alerts are deduped by stage
 * - ?mode=compliance_scan runs the guardrail scan for entitled companies only
 */

const tables = {}; // table -> { data, error }
const inserts = []; // { table, row }
let insertErrorFor = {}; // table -> error

function chain(table) {
  const res = () => tables[table] || { data: [], error: null };
  const c = {};
  for (const m of ['select', 'eq', 'in', 'not', 'lte', 'gte', 'lt', 'gt', 'limit', 'order', 'is']) {
    c[m] = jest.fn(() => c);
  }
  c.single = jest.fn(() => Promise.resolve({ data: (res().data || [])[0] || null, error: res().error }));
  c.maybeSingle = c.single;
  c.then = (resolve, reject) => Promise.resolve(res()).then(resolve, reject);
  c.insert = jest.fn((row) => {
    inserts.push({ table, row });
    return Promise.resolve({ error: insertErrorFor[table] || null });
  });
  c.upsert = jest.fn(() => Promise.resolve({ error: null }));
  c.update = jest.fn(() => ({ eq: jest.fn(() => Promise.resolve({ error: null })) }));
  return c;
}

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ from: jest.fn((t) => chain(t)) })),
}));
jest.mock('@/lib/twilio', () => ({ sendSMS: jest.fn() }));
jest.mock('@/lib/server-auth', () => ({
  authenticateRequest: jest.fn().mockResolvedValue({ user: null, error: null }),
}));
jest.mock('@/lib/supplier-pricing', () => ({
  pricesNeedAttention: jest.fn(() => ({ needsUpdate: false, daysSinceUpdate: 30, daysUntilStale: 335 })),
}));
jest.mock('@/lib/materials-database', () => ({ getMaterialsByTrade: jest.fn(() => []) }));
jest.mock('@/lib/state-compliance', () => ({
  getEnabledStates: jest.fn(() => []),
  isRulesStale: jest.fn(() => false),
  getStateRules: jest.fn(() => null),
}));

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.CRON_SECRET = 'test-cron-secret';

const { GET } = require('@/app/api/jenny-actions/route');

const req = (query = '') =>
  new Request(`http://localhost/api/jenny-actions/${query}`, {
    headers: { Authorization: 'Bearer test-cron-secret' },
  });

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

function certConfig(company) {
  return {
    company_id: 'comp-1',
    action_type: 'cert_expiration',
    enabled: true,
    config: { warn_days_before: [30, 14, 7] },
    company: { id: 'comp-1', name: 'Co', ...company },
  };
}

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  inserts.length = 0;
  insertErrorFor = {};
});

const logRows = () => inserts.filter((i) => i.table === 'jenny_action_log' && i.row.action_type === 'cert_expiration');

describe('entitlement', () => {
  const cert = { id: 'cert-1', worker_id: 'w1', cert_type: 'OSHA', cert_name: 'OSHA 10', expiration_date: day(5), worker: { full_name: 'Ann' } };

  test.each([
    ['Starter', { plan: 'starter', addons: [] }, false],
    ['Pro', { plan: 'pro', addons: ['jenny_pro'] }, false],
    ['Elite', { plan: 'elite', addons: [] }, true],
    ['Starter + keep_me_legal', { plan: 'starter', addons: ['keep_me_legal'] }, true],
    ['Starter + jenny_exec_admin', { plan: 'starter', addons: ['jenny_exec_admin'] }, true],
    ['Beta tester', { plan: 'starter', addons: [], is_beta_tester: true }, true],
  ])('%s', async (_label, company, runs) => {
    tables.jenny_action_configs = { data: [certConfig(company)], error: null };
    tables.worker_certifications = { data: [cert], error: null };
    tables.jenny_action_log = { data: [], error: null };

    const res = await GET(req());
    const body = await res.json();
    expect(res.status).toBe(200);
    if (runs) {
      expect(body.results.cert_expiration).toEqual({ checked: 1, acted: 1 });
      expect(logRows()).toHaveLength(1);
      expect(logRows()[0].row.metadata.alert_stage).toBe(7);
    } else {
      expect(body.results.cert_expiration).toEqual({ checked: 0, acted: 0 });
      expect(body.skipped_not_entitled.cert_expiration).toBe(1);
      expect(logRows()).toHaveLength(0);
    }
  });

  test('non-compliance actions still run on Starter', async () => {
    tables.jenny_action_configs = {
      data: [{ company_id: 'comp-1', action_type: 'contractor_payment', enabled: true, config: {}, company: { id: 'comp-1', plan: 'starter', addons: [] } }],
      error: null,
    };
    const res = await GET(req());
    const body = await res.json();
    expect(body.results.contractor_payment.checked).toBe(1);
    expect(body.skipped_not_entitled.contractor_payment).toBeUndefined();
  });
});

describe('failures are not "nothing to do"', () => {
  test('a failed certifications read returns 500 and names the action', async () => {
    tables.jenny_action_configs = { data: [certConfig({ plan: 'elite' })], error: null };
    tables.worker_certifications = { data: null, error: { message: 'permission denied' } };
    const res = await GET(req());
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(body.failures).toEqual([
      expect.objectContaining({ company_id: 'comp-1', action_type: 'cert_expiration', error: expect.stringContaining('permission denied') }),
    ]);
  });

  test('a failed dedupe read (jenny_action_log) fails rather than re-alerting', async () => {
    tables.jenny_action_configs = { data: [certConfig({ plan: 'elite' })], error: null };
    tables.worker_certifications = {
      data: [{ id: 'cert-1', worker_id: 'w1', cert_type: 'OSHA', cert_name: 'OSHA 10', expiration_date: day(5), worker: null }],
      error: null,
    };
    tables.jenny_action_log = { data: null, error: { message: 'timeout' } };
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(logRows()).toHaveLength(0);
  });

  test.each(['insurance_expiry', 'w9_compliance', 'classification_review', 'contract_end_date'])(
    '%s: failed worker_profiles read is a failure',
    async (actionType) => {
      tables.jenny_action_configs = {
        data: [{ company_id: 'comp-1', action_type: actionType, enabled: true, config: {}, company: { id: 'comp-1', plan: 'elite' } }],
        error: null,
      };
      tables.worker_profiles = { data: null, error: { message: 'boom' } };
      const res = await GET(req());
      const body = await res.json();
      expect(res.status).toBe(500);
      expect(body.failures[0].action_type).toBe(actionType);
    }
  );

  test('a failed compliance_alerts read in escalation is a failure', async () => {
    tables.jenny_action_configs = {
      data: [{ company_id: 'comp-1', action_type: 'compliance_escalation', enabled: true, config: {}, company: { id: 'comp-1', plan: 'elite' } }],
      error: null,
    };
    tables.compliance_alerts = { data: null, error: { message: 'boom' } };
    const res = await GET(req());
    expect(res.status).toBe(500);
  });

  test('a failed log insert is not counted as acted', async () => {
    tables.jenny_action_configs = { data: [certConfig({ plan: 'elite' })], error: null };
    tables.worker_certifications = {
      data: [{ id: 'cert-1', worker_id: 'w1', cert_type: 'OSHA', cert_name: 'OSHA 10', expiration_date: day(5), worker: null }],
      error: null,
    };
    tables.jenny_action_log = { data: [], error: null };
    insertErrorFor.jenny_action_log = { message: 'check constraint' };
    const res = await GET(req());
    const body = await res.json();
    expect(body.results.cert_expiration).toEqual({ checked: 1, acted: 0 });
  });
});

describe('cert alert dedupe through the route', () => {
  test('an expired cert already alerted (legacy row) is not alerted again', async () => {
    const exp = day(-20);
    tables.jenny_action_configs = { data: [certConfig({ plan: 'elite' })], error: null };
    tables.worker_certifications = {
      data: [{ id: 'cert-9', worker_id: 'w1', cert_type: 'OSHA', cert_name: 'OSHA 10', expiration_date: exp, worker: null }],
      error: null,
    };
    tables.jenny_action_log = {
      data: [{ target_id: 'cert-9', metadata: { expiration_date: exp, days_until_expiry: -19, is_expired: true } }],
      error: null,
    };
    const res = await GET(req());
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.results.cert_expiration).toEqual({ checked: 1, acted: 0 });
    expect(logRows()).toHaveLength(0);
  });

  test('crossing a new threshold alerts once', async () => {
    const exp = day(12);
    tables.jenny_action_configs = { data: [certConfig({ plan: 'elite' })], error: null };
    tables.worker_certifications = {
      data: [{ id: 'cert-8', worker_id: 'w1', cert_type: 'OSHA', cert_name: 'OSHA 10', expiration_date: exp, worker: null }],
      error: null,
    };
    tables.jenny_action_log = { data: [{ target_id: 'cert-8', metadata: { expiration_date: exp, alert_stage: 30 } }], error: null };
    await GET(req());
    expect(logRows()).toHaveLength(1);
    expect(logRows()[0].row.metadata.alert_stage).toBe(14);
  });
});

describe('?mode=compliance_scan', () => {
  test('scans entitled companies only and runs no other action', async () => {
    tables.worker_profiles = {
      data: [
        { company_id: 'elite-co', user_id: 'u1', classification: '1099_contractor', w9_received: false, contract_start_date: '2026-01-01' },
        { company_id: 'starter-co', user_id: 'u2', classification: '1099_contractor', w9_received: false },
      ],
      error: null,
    };
    tables.companies = {
      data: [
        { id: 'elite-co', plan: 'elite', addons: [], state: 'TX' },
        { id: 'starter-co', plan: 'starter', addons: [], state: 'TX' },
      ],
      error: null,
    };
    tables.time_entries = { data: [], error: null };
    tables.classification_guardrails = { data: [], error: null };
    tables.jenny_action_configs = { data: [certConfig({ plan: 'elite' })], error: null };

    const res = await GET(req('?mode=compliance_scan'));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.guardrail_scan.companies).toBe(1);
    expect(body.guardrail_scan.skipped_not_entitled).toBe(1);
    expect(body.results).toBeUndefined();
    expect(logRows()).toHaveLength(0);
    const guardrailInserts = inserts.filter((i) => i.table === 'classification_guardrails');
    expect(guardrailInserts.length).toBeGreaterThan(0);
    expect(guardrailInserts.every((i) => i.row.company_id === 'elite-co')).toBe(true);
  });

  test('a failed read returns 500', async () => {
    tables.worker_profiles = { data: null, error: { message: 'down' } };
    const res = await GET(req('?mode=compliance_scan'));
    expect(res.status).toBe(500);
  });

  test('rejects a bad cron secret', async () => {
    const res = await GET(new Request('http://localhost/api/jenny-actions/?mode=compliance_scan', { headers: { Authorization: 'Bearer nope' } }));
    expect(res.status).toBe(401);
  });
});
