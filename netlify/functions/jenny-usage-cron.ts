// Netlify Scheduled Function: Jenny Pro Usage Alert
// Runs daily at 13:20 UTC via netlify.toml schedule.
// Emails platform admins when a company's Jenny conversations for the month
// passed the alert threshold during the previous UTC day.

import { cronAuthHeaders } from '../../src/lib/cron-auth';

export default async function handler() {
  const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL || 'http://localhost:3000';
  const cronSecret = process.env.CRON_SECRET || '';

  try {
    const response = await fetch(`${siteUrl}/api/jenny-pro/usage-alerts/`, {
      method: 'GET',
      // Both headers carry the same secret — see src/lib/cron-auth.ts.
      headers: cronAuthHeaders(cronSecret),
    });

    const data = await response.json();
    console.log('[Jenny Usage Cron] Results:', JSON.stringify(data));

    return new Response(JSON.stringify({ success: response.ok, ...data }), {
      status: response.ok ? 200 : 500,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Jenny Usage Cron] Error:', error);
    return new Response(JSON.stringify({ error: 'Cron execution failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
