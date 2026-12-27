/**
 * @jest-environment node
 */

/** The admin area needs the authenticator code, checked on the server. */

const mockGetUser = jest.fn();
jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: (...args) => mockGetUser(...args) },
    from: () => {
      const q = { select: () => q, eq: () => q, single: async () => ({ data: null, error: {} }) };
      return q;
    },
  }),
}));

const { verifyPlatformAdmin } = require('@/lib/platform-admin');
const { GET } = require('@/app/api/admin/verify/route');

const request = (aal) => {
  const token = `h.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.s`;
  return new Request('http://localhost/api/admin/verify', { headers: { authorization: `Bearer ${token}` } });
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
  process.env.PLATFORM_ADMIN_EMAILS = 'admin@example.com';
  mockGetUser.mockResolvedValue({ data: { user: { id: '1', email: 'admin@example.com' } }, error: null });
});

it('refuses an admin who has only entered a password', async () => {
  expect(await verifyPlatformAdmin(request('aal1'))).toBeNull();
  expect(await (await GET(request('aal1'))).json()).toMatchObject({ isAdmin: true, secondStep: false });
});

it('lets an admin in once the code is entered', async () => {
  expect(await verifyPlatformAdmin(request('aal2'))).toEqual({ email: 'admin@example.com', userId: '1' });
  expect(await (await GET(request('aal2'))).json()).toMatchObject({ secondStep: true });
});

it('does not take the token\'s word when Supabase rejects it', async () => {
  mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'bad signature' } });
  expect(await verifyPlatformAdmin(request('aal2'))).toBeNull();
});

it('refuses someone else, code or no code', async () => {
  mockGetUser.mockResolvedValue({ data: { user: { id: '2', email: 'other@example.com' } }, error: null });
  expect(await verifyPlatformAdmin(request('aal2'))).toBeNull();
  expect((await GET(request('aal2'))).status).toBe(403);
});
