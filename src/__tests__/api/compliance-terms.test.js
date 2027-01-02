/**
 * @jest-environment node
 */

/**
 * GET/POST /api/compliance/terms — the clickwrap record for the Compliance
 * Features Terms. What matters: only an owner/admin who ticked the box for the
 * version on screen gets a row; the row is stamped by the server; a repeat is
 * harmless; and a failed write is never reported as accepted.
 */

let db;
let failInsert;
let authUser;

function query(table) {
  const filters = [];
  const api = {
    select: () => api,
    eq: (col, val) => {
      filters.push((r) => r[col] === val);
      return api;
    },
    maybeSingle: async () => {
      const hit = (db[table] || []).find((r) => filters.every((f) => f(r)));
      return { data: hit ? { ...hit } : null, error: null };
    },
    insert: async (row) => {
      if (failInsert) return { error: failInsert };
      const rows = db[table] || (db[table] = []);
      if (table === 'compliance_terms_acceptances'
        && rows.some((r) => r.user_id === row.user_id && r.terms_version === row.terms_version)) {
        return { error: { code: '23505', message: 'duplicate key' } };
      }
      rows.push({ accepted_at: '2026-12-31T20:00:00Z', ...row });
      return { error: null };
    },
  };
  return api;
}

jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (t) => query(t) }),
}));

jest.mock('@/lib/server-auth', () => {
  const { NextResponse } = require('next/server');
  return {
    authenticateRequest: jest.fn(async () =>
      authUser
        ? { user: authUser }
        : { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
    ),
  };
});

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';

const { GET, POST } = require('@/app/api/compliance/terms/route');
const { COMPLIANCE_TERMS_VERSION } = require('@/lib/compliance-terms');

function req(method, body, headers = {}) {
  return new Request('https://app.test/api/compliance/terms/', {
    method,
    headers: { 'content-type': 'application/json', 'user-agent': 'jest-browser', 'x-forwarded-for': '203.0.113.7, 10.0.0.1', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const accept = (extra = {}) => POST(req('POST', { version: COMPLIANCE_TERMS_VERSION, agreed: true, ...extra }));

beforeEach(() => {
  failInsert = null;
  authUser = { id: 'owner-1' };
  db = {
    users: [
      { id: 'owner-1', company_id: 'co-1', role: 'owner' },
      { id: 'admin-1', company_id: 'co-1', role: 'admin' },
      { id: 'worker-1', company_id: 'co-1', role: 'worker' },
      { id: 'wadmin-1', company_id: 'co-1', role: 'worker_admin' },
    ],
    compliance_terms_acceptances: [],
  };
});

describe('GET', () => {
  it('reports not accepted until the current version is accepted', async () => {
    const before = await (await GET(req('GET'))).json();
    expect(before).toEqual({ version: COMPLIANCE_TERMS_VERSION, accepted: false, acceptedAt: null });

    await accept();
    const after = await (await GET(req('GET'))).json();
    expect(after.accepted).toBe(true);
    expect(after.acceptedAt).toBeTruthy();
  });

  it('does not count acceptance of an older version', async () => {
    db.compliance_terms_acceptances.push({ user_id: 'owner-1', terms_version: 'older', accepted_at: 'x' });
    const body = await (await GET(req('GET'))).json();
    expect(body.accepted).toBe(false);
  });

  it('requires sign-in', async () => {
    authUser = null;
    expect((await GET(req('GET'))).status).toBe(401);
  });
});

describe('POST', () => {
  it('records who accepted which version, stamped by the server', async () => {
    const res = await accept();
    expect(res.status).toBe(200);
    expect(db.compliance_terms_acceptances).toHaveLength(1);
    const row = db.compliance_terms_acceptances[0];
    expect(row).toMatchObject({
      company_id: 'co-1',
      user_id: 'owner-1',
      terms_version: COMPLIANCE_TERMS_VERSION,
      user_role: 'owner',
      ip_address: '203.0.113.7',
      user_agent: 'jest-browser',
    });
  });

  it('ignores a company id sent by the browser', async () => {
    await accept({ company_id: 'someone-elses-company' });
    expect(db.compliance_terms_acceptances[0].company_id).toBe('co-1');
  });

  it('lets an admin accept too', async () => {
    authUser = { id: 'admin-1' };
    expect((await accept()).status).toBe(200);
  });

  it.each(['worker-1', 'wadmin-1'])('refuses %s, who cannot open compliance screens', async (id) => {
    authUser = { id };
    expect((await accept()).status).toBe(403);
    expect(db.compliance_terms_acceptances).toHaveLength(0);
  });

  it('requires the box to be ticked', async () => {
    const res = await POST(req('POST', { version: COMPLIANCE_TERMS_VERSION }));
    expect(res.status).toBe(400);
    expect(db.compliance_terms_acceptances).toHaveLength(0);
  });

  it('refuses a version other than the current one', async () => {
    const res = await accept({ version: 'stale-version' });
    expect(res.status).toBe(409);
    expect(db.compliance_terms_acceptances).toHaveLength(0);
  });

  it('treats a second click as success and keeps the first record', async () => {
    await accept();
    const res = await accept();
    expect(res.status).toBe(200);
    expect(db.compliance_terms_acceptances).toHaveLength(1);
  });

  it('never reports acceptance when the write fails', async () => {
    failInsert = { code: '42P01', message: 'relation does not exist' };
    const res = await accept();
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.accepted).toBeUndefined();
  });

  it('rejects a body that is not JSON', async () => {
    const res = await POST(new Request('https://app.test/api/compliance/terms/', { method: 'POST', body: 'nope' }));
    expect(res.status).toBe(400);
  });
});
