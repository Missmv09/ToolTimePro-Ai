/**
 * @jest-environment node
 */

// The scheduled function must report failure when the sweep does — a cron
// that logs "success" over a 500 hides missed-meal premiums nobody sees.

const handler = require('../../../netlify/functions/shift-compliance-cron').default;

function respond(status, body) {
  return Promise.resolve({ ok: status < 400, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
}

beforeEach(() => {
  process.env.URL = 'https://site.test';
  process.env.CRON_SECRET = 'cron-secret';
  global.fetch = jest.fn();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('calls the sweep route with the trailing slash and cron auth', async () => {
  global.fetch.mockReturnValue(respond(200, { success: true, results: { checked: 2 } }));
  const res = await handler();
  expect(res.status).toBe(200);
  const [url, init] = global.fetch.mock.calls[0];
  expect(url).toBe('https://site.test/api/timeclock/compliance-sweep/');
  expect(JSON.stringify(init.headers)).toContain('cron-secret');
});

test('a 500 from the sweep is a failed run', async () => {
  global.fetch.mockReturnValue(respond(500, { success: false, results: { failed: 1 } }));
  const res = await handler();
  expect(res.status).toBe(500);
  expect((await res.json()).success).toBe(false);
});

test('a non-JSON response (e.g. an HTML error page) is a failed run', async () => {
  global.fetch.mockReturnValue(respond(200, '<html>oops</html>'));
  const res = await handler();
  expect(res.status).toBe(500);
});

test('a network error is a failed run', async () => {
  global.fetch.mockRejectedValue(new Error('ECONNRESET'));
  const res = await handler();
  expect(res.status).toBe(500);
});
