// Netlify Scheduled Function: shift compliance safety-net sweep.
// Schedule lives in netlify.toml (hourly). Runs meal/rest/overtime detection
// for recently closed time entries the clock-out route did not finish, and
// flags shifts left open more than 16 hours.

import { cronAuthHeaders } from '../../src/lib/cron-auth';

export default async function handler() {
  const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL || 'http://localhost:3000';
  const cronSecret = process.env.CRON_SECRET || '';

  try {
    // Trailing slash: next.config.js has trailingSlash: true, and a 308 would drop the request.
    const response = await fetch(`${siteUrl}/api/timeclock/compliance-sweep/`, {
      method: 'GET',
      headers: cronAuthHeaders(cronSecret),
    });
    const raw = await response.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(raw);
    } catch {
      data = { body: raw.slice(0, 500) };
    }
    const ok = response.ok && data.success === true;
    if (ok) {
      console.log('[Shift Compliance Cron] Results:', JSON.stringify(data));
    } else {
      console.error(`[Shift Compliance Cron] Failed (HTTP ${response.status}):`, JSON.stringify(data));
    }
    return new Response(JSON.stringify({ ...data, success: ok }), {
      status: ok ? 200 : 500,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Shift Compliance Cron] Error:', error);
    return new Response(JSON.stringify({ success: false, error: 'Cron execution failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
