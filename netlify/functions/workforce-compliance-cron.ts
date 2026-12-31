// Netlify Scheduled Function: Workforce Compliance (weekly)
// Schedule lives in netlify.toml (Mondays 7am UTC).
//
// Runs the classification guardrail scan (1099 contractors who look like
// employees) for companies entitled to Compliance Autopilot. The per-company
// compliance actions — cert expiration, insurance expiry, W-9, classification
// review, contract end dates — are NOT run here: jenny-actions-cron already
// runs them every 15 minutes, and running the full action set again here only
// repeated that work.

import { callCronRoute } from '../../src/lib/cron-call';

export default async function handler() {
  return callCronRoute({
    label: 'Workforce Compliance Cron',
    path: '/api/jenny-actions/?mode=compliance_scan',
  });
}
