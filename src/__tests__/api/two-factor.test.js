/**
 * @jest-environment node
 */

/** Text-code sign-in: the server decides, and nothing is skipped or guessed. */

const mockDb = {};
const mockTwilioCreate = jest.fn(async () => ({}));
jest.mock('twilio', () => ({ __esModule: true, default: () => ({ messages: { create: mockTwilioCreate } }) }));

// A tiny in-memory stand-in for the four tables the routes touch.
const mockFrom = (table) => {
  const rows = (mockDb[table] = mockDb[table] || []);
  const filters = [];
  let action = { type: 'select' };
  const match = () => rows.filter((r) => filters.every((f) => f(r)));
  const run = () => {
    if (action.type === 'insert') {
      rows.push({ id: `${table}-${rows.length + 1}`, used: false, attempts: 0, created_at: new Date().toISOString(), ...action.values });
      return { data: null, error: null };
    }
    const hit = match();
    if (action.type === 'update') hit.forEach((r) => Object.assign(r, action.values));
    if (action.type === 'delete') mockDb[table] = rows.filter((r) => !hit.includes(r));
    return { data: hit, count: hit.length, error: null };
  };
  const q = {
    select: () => q,
    insert: (values) => ((action = { type: 'insert', values }), q),
    upsert: (values) => ((action = { type: 'insert', values }), q),
    update: (values) => ((action = { type: 'update', values }), q),
    delete: () => ((action = { type: 'delete' }), q),
    eq: (k, v) => (filters.push((r) => r[k] === v), q),
    gte: (k, v) => (filters.push((r) => r[k] >= v), q),
    order: () => q,
    limit: () => q,
    maybeSingle: async () => {
      const { data } = run();
      return { data: data[data.length - 1] || null, error: null };
    },
    then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
  };
  return q;
};
jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: async (token) => (token ? { data: { user: { id: 'u1' } }, error: null } : { data: { user: null }, error: {} }) },
    from: (table) => mockFrom(table),
  }),
}));

const token = `h.${Buffer.from(JSON.stringify({ session_id: 's1', aal: 'aal1' })).toString('base64url')}.s`;
const call = async (handler, method, body) => {
  const res = await handler(new Request('http://localhost/x', {
    method,
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body || {}),
  }));
  return { status: res.status, body: await res.json() };
};

const check = require('@/app/api/auth/2fa/check-device/route').POST;
const send = require('@/app/api/auth/2fa/send-code/route').POST;
const verify = require('@/app/api/auth/2fa/verify-code/route').POST;
const settings = require('@/app/api/auth/2fa/settings/route');

const PHONE = '5555550100';
const newestCode = () => mockDb.two_fa_codes[mockDb.two_fa_codes.length - 1].code;
const wrong = () => (newestCode() === '111111' ? '222222' : '111111');

beforeEach(() => {
  Object.keys(mockDb).forEach((k) => delete mockDb[k]);
  mockDb.users = [{ id: 'u1', is_active: true, two_fa_enabled: true, two_fa_phone: PHONE }];
  mockTwilioCreate.mockClear();
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'x',
    TWILIO_ACCOUNT_SID: 'x', TWILIO_AUTH_TOKEN: 'x', TWILIO_PHONE_NUMBER: '+15555550199',
  });
});

describe('after the password', () => {
  it('refuses an account that was turned off', async () => {
    mockDb.users[0].is_active = false;
    expect(await call(check, 'POST')).toEqual({ status: 403, body: { error: 'account_inactive' } });
  });

  it('asks nothing of an account without text codes', async () => {
    mockDb.users[0].two_fa_enabled = false;
    expect((await call(check, 'POST')).body).toEqual({ required: false, trusted: false });
    expect(mockDb.users[0].last_login_at).toBeTruthy();
  });

  it('lets a brand-new account with no profile through to set itself up', async () => {
    mockDb.users = [];
    expect((await call(check, 'POST')).body.required).toBe(false);
  });

  it('asks an unknown device for the code, and opens the session only once it is right', async () => {
    expect((await call(check, 'POST', { deviceToken: 'made-up' })).body).toEqual({ required: true, trusted: false });
    expect(mockDb.two_fa_sessions || []).toHaveLength(0);

    expect((await call(send, 'POST')).body).toEqual({ sent: true, phoneLast4: '0100' });
    expect((await call(verify, 'POST', { code: wrong() })).status).toBe(400);
    expect(mockDb.two_fa_sessions || []).toHaveLength(0);

    const ok = await call(verify, 'POST', { code: newestCode(), trustDevice: true });
    expect(ok.body.verified).toBe(true);
    expect(mockDb.two_fa_sessions).toMatchObject([{ session_id: 's1', user_id: 'u1' }]);

    // and the device it trusted is not asked again
    expect((await call(check, 'POST', { deviceToken: ok.body.deviceToken })).body).toEqual({ required: true, trusted: true });
  });

  it('retires a code after five wrong guesses, even when the sixth is right', async () => {
    await call(send, 'POST');
    for (let i = 0; i < 5; i++) await call(verify, 'POST', { code: wrong() });
    expect((await call(verify, 'POST', { code: newestCode() })).status).toBe(400);
  });

  it('stops texting after five codes in the window', async () => {
    for (let i = 0; i < 5; i++) expect((await call(send, 'POST')).status).toBe(200);
    expect((await call(send, 'POST')).status).toBe(429);
    expect(mockTwilioCreate).toHaveBeenCalledTimes(5);
  });
});

describe('turning text codes on and off', () => {
  it('turns on only once the phone has proved it gets the code', async () => {
    mockDb.users[0] = { id: 'u1', is_active: true, two_fa_enabled: false, two_fa_phone: null };
    expect((await call(settings.POST, 'POST', { phone: PHONE })).body).toEqual({ codeSent: true });
    expect(mockDb.users[0].two_fa_enabled).toBe(false);

    // a code sent to one phone does not prove another
    expect((await call(settings.POST, 'POST', { phone: '5555550111', code: newestCode() })).status).toBe(400);
    expect((await call(settings.POST, 'POST', { phone: PHONE, code: newestCode() })).body.enabled).toBe(true);
    expect(mockDb.users[0]).toMatchObject({ two_fa_enabled: true, two_fa_phone: PHONE });
    // the session that turned it on keeps working
    expect(mockDb.two_fa_sessions).toHaveLength(1);
  });

  it('will not swap the phone while on, nor turn off without a code', async () => {
    expect((await call(settings.POST, 'POST', { phone: '5555550111' })).status).toBe(409);
    expect((await call(settings.DELETE, 'DELETE')).status).toBe(400);
    expect(mockDb.users[0].two_fa_enabled).toBe(true);

    await call(send, 'POST');
    expect((await call(settings.DELETE, 'DELETE', { code: newestCode() })).body.enabled).toBe(false);
    expect(mockDb.users[0]).toMatchObject({ two_fa_enabled: false, two_fa_phone: null });
  });

  it('says so when the account has no profile to save to', async () => {
    mockDb.users = [];
    expect((await call(settings.POST, 'POST', { phone: PHONE })).status).toBe(400);
  });
});
