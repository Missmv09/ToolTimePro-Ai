// Calls one of our own API routes from a Netlify scheduled function and
// reports the route's real outcome.
//
// The scheduled functions used to `fetch` the route and return
// `{ success: true }` with status 200 whatever came back, so a 401 (CRON_SECRET
// unset or wrong) or a 500 looked like a good run in the Netlify log. Here a
// non-2xx answer, or a body that is not JSON, is a failed run: status 500 and
// an error line that names the route and the status.

import { cronAuthHeaders } from './cron-auth';

export interface CronCallOptions {
  /** Prefix for log lines, e.g. "Workforce Compliance Cron". */
  label: string;
  /** Route path with trailing slash (next.config.js has trailingSlash: true). */
  path: string;
  /** Optional: keep only these parts of the route's JSON in the log/response. */
  pick?: (data: Record<string, unknown>) => Record<string, unknown>;
}

export async function callCronRoute({ label, path, pick }: CronCallOptions): Promise<Response> {
  const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL || 'http://localhost:3000';
  const cronSecret = process.env.CRON_SECRET || '';
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  if (!cronSecret.trim()) {
    console.error(`[${label}] CRON_SECRET is not set for this function; the route would answer 401.`);
    return json({ success: false, error: 'CRON_SECRET not configured' }, 500);
  }

  try {
    const response = await fetch(`${siteUrl}${path}`, {
      method: 'GET',
      headers: cronAuthHeaders(cronSecret),
    });

    let data: Record<string, unknown> = {};
    let parsed = true;
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      parsed = false;
    }

    const summary = pick && parsed ? pick(data) : data;
    if (!response.ok || !parsed) {
      console.error(
        `[${label}] ${path} failed: HTTP ${response.status}${parsed ? '' : ' (non-JSON body)'}`,
        JSON.stringify(summary)
      );
      return json({ success: false, status: response.status, ...summary }, 500);
    }

    console.log(`[${label}] Results:`, JSON.stringify(summary));
    return json({ success: true, ...summary }, 200);
  } catch (error) {
    console.error(`[${label}] Error calling ${path}:`, error);
    return json({ success: false, error: 'Cron execution failed' }, 500);
  }
}
