/**
 * @jest-environment node
 */
import { callCronRoute } from '@/lib/cron-call';

const realFetch = global.fetch;

function mockFetch(status, body, { json = true } = {}) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: json ? () => Promise.resolve(body) : () => Promise.reject(new SyntaxError('Unexpected token <')),
  });
}

beforeEach(() => {
  process.env.CRON_SECRET = 'secret-value';
  process.env.URL = 'https://site.example';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  global.fetch = realFetch;
  jest.restoreAllMocks();
});

describe('callCronRoute', () => {
  test('200 from the route is a successful run', async () => {
    mockFetch(200, { message: 'ok', results: {} });
    const res = await callCronRoute({ label: 'T', path: '/api/x/' });
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      'https://site.example/api/x/',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer secret-value', 'X-Cron-Secret': 'secret-value' }) })
    );
  });

  test.each([401, 403, 500, 502])('HTTP %i from the route fails the run', async (status) => {
    mockFetch(status, { error: 'Unauthorized' });
    const res = await callCronRoute({ label: 'T', path: '/api/x/' });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.status).toBe(status);
  });

  test('a non-JSON body (e.g. an HTML error page) fails the run', async () => {
    mockFetch(200, null, { json: false });
    const res = await callCronRoute({ label: 'T', path: '/api/x/' });
    expect(res.status).toBe(500);
  });

  test('unset CRON_SECRET fails without calling the route', async () => {
    process.env.CRON_SECRET = '';
    global.fetch = jest.fn();
    const res = await callCronRoute({ label: 'T', path: '/api/x/' });
    expect(res.status).toBe(500);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('a network error fails the run', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const res = await callCronRoute({ label: 'T', path: '/api/x/' });
    expect(res.status).toBe(500);
  });
});

describe('workforce-compliance-cron', () => {
  test('calls only the compliance scan mode and propagates failure', async () => {
    const { default: handler } = require('../../../netlify/functions/workforce-compliance-cron');
    mockFetch(500, { error: 'Compliance scan failed' });
    const res = await handler();
    expect(res.status).toBe(500);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe('https://site.example/api/jenny-actions/?mode=compliance_scan');

    mockFetch(200, { message: 'Compliance scan complete', guardrail_scan: { companies: 1 } });
    const ok = await handler();
    expect(ok.status).toBe(200);
  });

  test('jenny-actions-cron reports a 401 as a failure', async () => {
    const { default: handler } = require('../../../netlify/functions/jenny-actions-cron');
    mockFetch(401, { error: 'Unauthorized' });
    const res = await handler();
    expect(res.status).toBe(500);
  });
});
