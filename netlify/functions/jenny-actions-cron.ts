// Netlify Scheduled Function: Jenny Autonomous Actions
// Runs every 15 minutes via netlify.toml schedule
// Calls the internal API route which handles all action logic.
// A non-2xx answer from the route (bad CRON_SECRET, a failed action) is a
// failed run — see src/lib/cron-call.ts.

import { callCronRoute } from '../../src/lib/cron-call';

export default async function handler() {
  return callCronRoute({ label: 'Jenny Cron', path: '/api/jenny-actions/' });
}
