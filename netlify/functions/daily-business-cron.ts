// Netlify Scheduled Function: Daily Business Checks
// Runs every day at 7am UTC via netlify.toml schedule
// Covers: quote expiration, contractor payments, compliance escalation,
// review requests. A non-2xx answer from the route is a failed run — see
// src/lib/cron-call.ts.

import { callCronRoute } from '../../src/lib/cron-call';

export default async function handler() {
  return callCronRoute({
    label: 'Daily Business Cron',
    path: '/api/jenny-actions/',
    pick: (data) => {
      const results = (data.results || {}) as Record<string, unknown>;
      return {
        quote_expiration: results.quote_expiration,
        contractor_payment: results.contractor_payment,
        compliance_escalation: results.compliance_escalation,
        review_request: results.review_request,
        ...(data.failures ? { failures: data.failures } : {}),
      };
    },
  });
}
