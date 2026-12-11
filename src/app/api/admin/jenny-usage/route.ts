import { NextResponse } from 'next/server';
import { verifyPlatformAdmin, getAdminClient } from '@/lib/platform-admin';
import { getJennyUsage, monthPeriod, parseMonth, alertThreshold } from '@/lib/jenny-usage';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/jenny-usage?month=YYYY-MM
 * Jenny Pro usage per company for a calendar month (UTC), busiest first.
 * Defaults to the current month, counted up to now.
 */
export async function GET(request: Request) {
  const admin = await verifyPlatformAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const requested = new URL(request.url).searchParams.get('month');
  const now = new Date();
  const period = requested ? parseMonth(requested) : monthPeriod(now);
  if (!period) {
    return NextResponse.json({ error: 'month must be YYYY-MM' }, { status: 400 });
  }

  try {
    const to = period.to.getTime() > now.getTime() ? now : period.to;
    const companies = await getJennyUsage(getAdminClient(), { from: period.from, to });
    return NextResponse.json({
      month: period.label,
      threshold: alertThreshold(),
      companies,
    });
  } catch (error) {
    console.error('Admin Jenny usage error:', error);
    return NextResponse.json({ error: 'Failed to load Jenny usage' }, { status: 500 });
  }
}
