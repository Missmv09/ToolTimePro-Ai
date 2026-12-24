/**
 * @jest-environment node
 */

// Every Twilio callback URL that Jenny's voice route hands back must end in a
// slash. next.config sets trailingSlash, so a slash-less URL gets a redirect,
// and Twilio follows that redirect as a GET: the call then hears the health
// check line instead of Jenny. Supabase is mocked; nothing calls Twilio.

let settingsRow = null;

const mockSupabase = {
  from: jest.fn(() => {
    const q = {};
    ['select', 'eq'].forEach((m) => { q[m] = jest.fn(() => q); });
    q.maybeSingle = jest.fn(() => Promise.resolve({ data: settingsRow }));
    return q;
  }),
};

jest.mock('@/lib/jenny-voice', () => {
  const actual = jest.requireActual('@/lib/jenny-voice');
  return {
    ...actual,
    getServiceSupabase: () => mockSupabase,
    resolveCompany: jest.fn(() => Promise.resolve({ id: 'comp-1', name: 'Green Co' })),
  };
});

const { POST } = require('@/app/api/jenny-pro/voice/route');

function callRequest() {
  const params = new URLSearchParams({ To: '+15550001111', From: '+15559998888', CallSid: 'CAtest' });
  return new Request('http://localhost/api/jenny-pro/voice/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
}

function callbackUrls(xml) {
  const urls = [];
  for (const m of xml.matchAll(/action="([^"]+)"/g)) urls.push(m[1]);
  for (const m of xml.matchAll(/<Redirect[^>]*>([^<]+)<\/Redirect>/g)) urls.push(m[1]);
  return urls;
}

describe('/api/jenny-pro/voice callback URLs', () => {
  beforeEach(() => { settingsRow = null; });

  it('rings the owner with an after-dial URL that ends in a slash', async () => {
    settingsRow = { escalation_phone: '+15551234567', language: 'en' };
    const xml = await (await POST(callRequest())).text();
    expect(xml).toContain('<Dial');
    expect(callbackUrls(xml)).toEqual(['/api/jenny-pro/voice/after-dial/']);
  });

  it('hands the call to Jenny with a gather URL that ends in a slash', async () => {
    settingsRow = { language: 'en' };
    const xml = await (await POST(callRequest())).text();
    expect(callbackUrls(xml)).toEqual(['/api/jenny-pro/voice/gather/']);
  });
});
