/**
 * @jest-environment node
 */

/** /api/growth/lead: what is saved, and that no visitor gets an unasked email. */

const mockMaybeSingle = jest.fn();
const mockInsert = jest.fn();
const mockUpdateEq = jest.fn();
const mockUpdate = jest.fn(() => ({ eq: mockUpdateEq }));
const mockFrom = jest.fn(() => ({
  select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }),
  insert: mockInsert,
  update: mockUpdate,
}));
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({ from: mockFrom })) }));

const mockSendEmail = jest.fn().mockResolvedValue(undefined);
jest.mock('@/lib/email', () => ({ sendToolResultEmail: (...args) => mockSendEmail(...args) }));

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.RESEND_API_KEY = 'test-resend-key';

const { POST } = require('@/app/api/growth/lead/route');

const submit = (body) =>
  POST(
    new Request('http://localhost/api/growth/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );

const INTEREST = {
  name: 'Sam Rivera',
  email: 'Sam@Example.com',
  phone: '555-0100',
  trade: 'hvac',
  source: 'compare',
  sourceDetail: 'jobber',
  page: '/compare/jobber/',
  landingPage: '/',
  utmSource: 'facebook',
  language: 'en',
  marketingConsent: false,
  website: '',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockMaybeSingle.mockResolvedValue({ data: null, error: null });
  mockInsert.mockResolvedValue({ error: null });
  mockUpdateEq.mockResolvedValue({ error: null });
});

describe('POST /api/growth/lead', () => {
  it('saves the visitor with the page and source that brought them', async () => {
    const response = await submit(INTEREST);
    expect(response.status).toBe(200);
    expect(mockFrom).toHaveBeenCalledWith('growth_leads');
    expect(mockInsert).toHaveBeenCalledTimes(1);
    const row = mockInsert.mock.calls[0][0];
    expect(row).toMatchObject({
      email: 'sam@example.com',
      name: 'Sam Rivera',
      trade: 'hvac',
      source: 'compare',
      source_detail: 'jobber',
      landing_page: '/',
      utm_source: 'facebook',
      marketing_consent: false,
    });
    expect(row.metadata.phone).toBe('555-0100');
    expect(row.metadata.touches[0].page).toBe('/compare/jobber/');
  });

  it.each(['home', 'pricing', 'compare', 'industry', 'demo'])(
    'sends no email to someone who asked to be contacted from: %s',
    async (source) => {
      // resultData is browser-supplied, so it must not be able to trigger one.
      const response = await submit({ ...INTEREST, source, resultData: { penalty: 6000 } });
      expect(response.status).toBe(200);
      expect(mockInsert).toHaveBeenCalledTimes(1);
      expect(mockSendEmail).not.toHaveBeenCalled();
    }
  );

  it('adds to the same person on a second form instead of duplicating them', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { id: 'lead-1', metadata: { touches: [{ source: 'home' }] }, marketing_consent: false },
      error: null,
    });
    expect((await submit(INTEREST)).status).toBe(200);
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'lead-1');
    expect(mockUpdate.mock.calls[0][0].metadata.touches).toHaveLength(2);
  });

  it('saves nothing when a bot fills the hidden field', async () => {
    expect((await submit({ ...INTEREST, website: 'http://spam.example' })).status).toBe(200);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('rejects a bad email and reports a failed save', async () => {
    expect((await submit({ ...INTEREST, email: 'nope' })).status).toBe(400);
    mockInsert.mockResolvedValue({ error: { code: '42501', message: 'denied' } });
    expect((await submit(INTEREST)).status).toBe(500);
  });
});
