/**
 * @jest-environment node
 */
const mockAuth = jest.fn();
jest.mock('@/lib/server-auth', () => ({ authenticateRequest: (...a) => mockAuth(...a) }));
const mockSingle = jest.fn();
jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ single: mockSingle }) }) }) }),
}));
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
const { requireCompanyMember } = require('@/lib/company-member');

beforeEach(() => {
  mockAuth.mockResolvedValue({ user: { id: 'u1' } });
  mockSingle.mockResolvedValue({ data: { company_id: 'co-1', company: { name: 'Acme', email: 'a@example.com' } } });
});

it('returns the company the signed-in user belongs to', async () => {
  const m = await requireCompanyMember({}, 'co-1');
  expect(m.companyId).toBe('co-1');
  expect(m.company).toEqual({ name: 'Acme', email: 'a@example.com' });
});

it("refuses another company's id", async () => {
  expect((await requireCompanyMember({}, 'co-2')).error.status).toBe(403);
});

it('refuses an account with no company', async () => {
  mockSingle.mockResolvedValue({ data: null });
  expect((await requireCompanyMember({})).error.status).toBe(403);
});

it('passes a failed sign-in straight through', async () => {
  mockAuth.mockResolvedValue({ error: { status: 401 } });
  expect((await requireCompanyMember({})).error.status).toBe(401);
});
