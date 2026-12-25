/**
 * @jest-environment node
 */

// The customer portal runs with the service role, which skips row security, so
// keeping customers apart depends on every query filtering by the session's
// customer. These tests run the real route against a small in-memory database
// that holds two customers of the SAME company. They need no secrets, so they
// run on every change; cypress/e2e/portal-isolation.cy.js covers the same
// boundary on the deployed sandbox when its two tokens are set.

const { createHash } = require('crypto');

jest.mock('@/lib/email', () => ({ sendPortalMagicLinkEmail: jest.fn().mockResolvedValue({}) }));

let mockDb;
jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (t) => mockQuery(t) }),
}));

// Applies filters for real. A query that forgets one returns everybody's rows.
function mockQuery(table) {
  const filters = [];
  let write = null;
  let one = false;
  const run = () => {
    if (!mockDb[table]) mockDb[table] = [];
    if (write?.insert) {
      mockDb[table].push(...[].concat(write.insert));
      return { data: null, error: null };
    }
    const rows = mockDb[table].filter((r) => filters.every((f) => f(r)));
    if (write?.update) rows.forEach((r) => Object.assign(r, write.update));
    return { data: one ? rows[0] || null : rows, error: null, count: rows.length };
  };
  const q = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (c, v) => (filters.push((r) => r[c] === v), q),
    neq: (c, v) => (filters.push((r) => r[c] !== v), q),
    in: (c, v) => (filters.push((r) => v.includes(r[c])), q),
    single: () => ((one = true), q),
    maybeSingle: () => ((one = true), q),
    insert: (v) => ((write = { insert: v }), q),
    update: (v) => ((write = { update: v }), q),
    then: (ok, bad) => Promise.resolve(run()).then(ok, bad),
  };
  return q;
}

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role';

const { NextRequest } = require('next/server');
const { GET, POST } = require('@/app/api/portal/route');

const TOKEN = { A: 'a'.repeat(96), B: 'b'.repeat(96) };
const id = (who, n) => `${who === 'A' ? 'aaaaaaaa' : 'bbbbbbbb'}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const COMPANY = 'cccccccc-0000-4000-8000-000000000001';
const FUTURE = '2099-01-01T00:00:00Z';

function rowsFor(who) {
  const own = { customer_id: id(who, 1), company_id: COMPANY };
  const mark = `PRIVATE-${who}`;
  return {
    customer_sessions: [{ id: id(who, 2), ...own, token: createHash('sha256').update(TOKEN[who]).digest('hex'), is_active: true, expires_at: FUTURE, email: `${who}@example.com` }],
    customers: [{ id: id(who, 1), company_id: COMPANY, name: `${mark} customer`, email: `${who.toLowerCase()}@example.com`, sms_consent: false }],
    jobs: ['scheduled', 'in_progress', 'completed'].map((status, n) => ({ id: id(who, 10 + n), ...own, status, title: `${mark} job`, scheduled_date: '2026-12-30' })),
    invoices: [{ id: id(who, 20), ...own, status: 'sent', invoice_number: `${mark} invoice`, total: 100, amount_paid: 0 }],
    quotes: [{ id: id(who, 30), ...own, status: 'sent', title: `${mark} quote`, total: 100 }],
    job_photos: [10, 11, 12].map((n) => ({ id: id(who, 40 + n), job_id: id(who, n), photo_url: `${mark} photo` })),
    job_notes: [10, 11].map((n) => ({ id: id(who, 60 + n), job_id: id(who, n), note: `${mark} note`, is_internal: false })),
    job_assignments: [10, 11].map((n) => ({ job_id: id(who, n), user: { full_name: `${mark} worker` } })),
    portal_messages: [{ id: id(who, 80), ...own, sender_type: 'contractor', is_read: false, message: `${mark} message` }],
    portal_documents: [{ id: id(who, 81), ...own, title: `${mark} document` }],
    reschedule_requests: [{ id: id(who, 82), ...own, job_id: id(who, 10), status: 'pending', reason: `${mark} reason` }],
  };
}

beforeEach(() => {
  mockDb = { companies: [{ id: COMPANY, name: 'Shared Company', phone: '555' }], users: [], notifications: [] };
  for (const who of ['A', 'B']) {
    for (const [table, rows] of Object.entries(rowsFor(who))) mockDb[table] = [...(mockDb[table] || []), ...rows];
  }
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const headers = (token) => ({ 'content-type': 'application/json', ...(token ? { 'x-portal-token': token } : {}) });
const get = async (token, action, extra = '') => {
  const res = await GET(new NextRequest(`https://x.test/api/portal?action=${action}${extra}`, { headers: headers(token) }));
  return { status: res.status, text: JSON.stringify(await res.json()) };
};
const post = async (token, body) =>
  (await POST(new NextRequest('https://x.test/api/portal', { method: 'POST', headers: headers(token), body: JSON.stringify(body) }))).status;

const ACTIONS = ['dashboard', 'profile', 'appointments', 'invoices', 'quotes', 'tracker', 'photos', 'messages', 'documents', 'history', 'sms_preferences'];

describe.each([['A', 'B'], ['B', 'A']])('customer %s', (me, other) => {
  it.each(ACTIONS)('sees no record of the other customer in %s', async (action) => {
    const { status, text } = await get(TOKEN[me], action);
    expect(status).toBe(200);
    // Guard against an empty pass: my own records must be there.
    if (action !== 'sms_preferences') expect(text).toContain(`PRIVATE-${me}`);
    expect(text).not.toContain(`PRIVATE-${other}`);
    expect(text).not.toContain(id(other, 0).slice(0, 8));
  });

  it("cannot open the other customer's job photos by id", async () => {
    expect((await get(TOKEN[me], 'photos', `&jobId=${id(me, 11)}`)).status).toBe(200);
    const theirs = await get(TOKEN[me], 'photos', `&jobId=${id(other, 11)}`);
    expect(theirs.status).toBe(404);
    expect(theirs.text).not.toContain('PRIVATE');
  });

  it("cannot read messages by the other customer's job id", async () => {
    expect((await get(TOKEN[me], 'messages', `&jobId=${id(other, 11)}`)).text).not.toContain(`PRIVATE-${other}`);
  });

  it("cannot reschedule or message about the other customer's job", async () => {
    const jobId = id(other, 10);
    expect(await post(TOKEN[me], { action: 'request_reschedule', jobId, requestedDate: '2027-01-05' })).toBe(404);
    expect(await post(TOKEN[me], { action: 'send_message', jobId, message: 'hi' })).toBe(404);
    expect(mockDb.portal_messages).toHaveLength(2);
    expect(await post(TOKEN[me], { action: 'send_message', jobId: id(me, 10), message: 'hi' })).toBe(200);
  });

  it("changes only their own read marks and text settings", async () => {
    await post(TOKEN[me], { action: 'mark_messages_read' });
    await post(TOKEN[me], { action: 'update_sms_preferences', sms_consent: true });
    expect(mockDb.portal_messages.find((m) => m.customer_id === id(other, 1)).is_read).toBe(false);
    expect(mockDb.customers.find((c) => c.id === id(other, 1)).sms_consent).toBe(false);
  });
});

it.each([['missing', undefined], ['malformed', 'short'], ['unknown', 'f'.repeat(96)]])('turns away a %s token', async (_, token) => {
  expect((await get(token, 'invoices')).status).toBe(401);
  expect(await post(token, { action: 'send_message', message: 'hi' })).toBe(401);
});

it('turns away an expired or signed-out session', async () => {
  mockDb.customer_sessions[0].expires_at = '2020-01-01T00:00:00Z';
  mockDb.customer_sessions[1].is_active = false;
  expect((await get(TOKEN.A, 'invoices')).status).toBe(401);
  expect((await get(TOKEN.B, 'invoices')).status).toBe(401);
});

it('answers normally after a sign-in link request, a message and a reschedule', async () => {
  mockDb.users = [{ id: 'owner', company_id: COMPANY, role: 'owner', is_active: true }];
  jest.spyOn(console, 'log').mockImplementation(() => {});
  expect(await post(TOKEN.A, { action: 'send_message', message: 'hi' })).toBe(200);
  expect(await post(TOKEN.A, { action: 'request_reschedule', jobId: id('A', 10), requestedDate: '2027-01-05' })).toBe(200);
  // The contractor hears about it, and only one alert goes out
  expect(mockDb.notifications).toHaveLength(1);
  expect(await post(undefined, { action: 'send_login_link', email: 'a@example.com' })).toBe(200);
  expect(mockDb.jenny_action_log.length).toBe(3);
});

it('never writes a sign-in link to the server log', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  await post(undefined, { action: 'send_login_link', email: 'a@example.com' });
  expect(JSON.stringify(log.mock.calls)).not.toContain('token=');
});
