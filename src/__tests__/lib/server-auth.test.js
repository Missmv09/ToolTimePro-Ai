/**
 * @jest-environment node
 */
// The user id in a token is only worth something once Supabase has checked the
// token's signature. Reading it ourselves let anyone who knew a user id in.
const mockGetUser = jest.fn();
jest.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { getUser: (...a) => mockGetUser(...a) } }) }));

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

const { authenticateRequest } = require('@/lib/server-auth');

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const unsigned = `${b64({ alg: 'none' })}.${b64({ sub: 'user-1', exp: Math.floor(Date.now() / 1000) + 3600 })}.x`;
const request = (token) => new Request('http://localhost/api/x', { headers: token ? { Authorization: `Bearer ${token}` } : {} });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('accepts a token Supabase vouches for', async () => {
  mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1', email: 'a@example.com' } }, error: null });
  const { user } = await authenticateRequest(request('good'));
  expect(user.id).toBe('user-1');
});

it('refuses a well-formed token that Supabase rejects', async () => {
  mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid JWT' } });
  const { user, error } = await authenticateRequest(request(unsigned));
  expect(user).toBeUndefined();
  expect(error.status).toBe(401);
});

it('refuses when Supabase cannot be reached', async () => {
  mockGetUser.mockRejectedValue(new Error('network'));
  const { user, error } = await authenticateRequest(request(unsigned));
  expect(user).toBeUndefined();
  expect(error.status).toBe(401);
});
