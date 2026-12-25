/**
 * @jest-environment node
 */

/** /api/admin/leads: only the platform admin may read who contacted us. */

const mockVerify = jest.fn();
const mockResults = {};
const mockFilters = [];
const mockFrom = jest.fn((table) => {
  const query = {
    select: () => query,
    order: () => query,
    is: (...args) => (mockFilters.push([table, 'is', ...args]), query),
    like: (...args) => (mockFilters.push([table, 'like', ...args]), query),
    limit: () => Promise.resolve(mockResults[table]),
  };
  return query;
});
jest.mock('@/lib/platform-admin', () => ({
  verifyPlatformAdmin: (...args) => mockVerify(...args),
  getAdminClient: () => ({ from: mockFrom }),
}));

const { GET } = require('@/app/api/admin/leads/route');
const request = () => new Request('http://localhost/api/admin/leads');

beforeEach(() => {
  jest.clearAllMocks();
  mockFilters.length = 0;
  mockVerify.mockResolvedValue({ email: 'admin@example.com', userId: '1' });
  mockResults.growth_leads = { data: [], error: null };
  mockResults.leads = { data: [], error: null };
});

it('refuses anyone who is not the platform admin, without reading a thing', async () => {
  mockVerify.mockResolvedValue(null);
  const response = await GET(request());
  expect(response.status).toBe(403);
  expect(mockFrom).not.toHaveBeenCalled();
});

it('returns the leads, and never a contractor\'s own', async () => {
  mockResults.growth_leads.data = [
    { id: '1', email: 'sam@example.com', source: 'home', metadata: {}, first_seen_at: '2026-12-26T00:00:00Z', last_seen_at: '2026-12-26T00:00:00Z' },
  ];
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect((await response.json()).leads).toHaveLength(1);
  expect(mockFilters).toContainEqual(['leads', 'is', 'company_id', null]);
  expect(mockFilters).toContainEqual(['leads', 'like', 'message', 'Demo interest:%']);
});

it('says so when the read fails rather than showing an empty list', async () => {
  mockResults.growth_leads = { data: null, error: { message: 'down' } };
  expect((await GET(request())).status).toBe(500);
});
